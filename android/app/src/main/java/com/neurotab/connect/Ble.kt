package com.neurotab.connect

import android.Manifest
import android.annotation.SuppressLint
import android.bluetooth.BluetoothDevice
import android.bluetooth.BluetoothGatt
import android.bluetooth.BluetoothGattCharacteristic
import android.bluetooth.BluetoothGattDescriptor
import android.bluetooth.BluetoothGattServer
import android.bluetooth.BluetoothGattServerCallback
import android.bluetooth.BluetoothGattService
import android.bluetooth.BluetoothManager
import android.bluetooth.BluetoothProfile
import android.bluetooth.le.AdvertiseCallback
import android.bluetooth.le.AdvertiseData
import android.bluetooth.le.AdvertiseSettings
import android.content.Context
import android.content.pm.PackageManager
import android.os.Build
import android.os.ParcelUuid
import android.util.Base64
import org.json.JSONObject
import java.io.IOException
import java.util.UUID
import java.util.concurrent.ConcurrentHashMap
import java.util.concurrent.LinkedBlockingQueue
import java.util.concurrent.Semaphore
import java.util.concurrent.TimeUnit
import java.util.concurrent.atomic.AtomicInteger

/**
 * Bluetooth LE com a Ponte (em teste). O celular anuncia o serviço NeuroTab; a Ponte do computador se conecta.
 * Quando o Wi-Fi não alcança o computador, a Api manda os pedidos por aqui (o protocolo está em BleProto e
 * ponte/bletunnel.go). Arquivos grandes esperam o Wi-Fi: o Bluetooth LE é lento para eles.
 */
@SuppressLint("MissingPermission")
object Ble {
    private val CCCD: UUID = UUID.fromString("00002902-0000-1000-8000-00805f9b34fb")
    @Volatile private var server: BluetoothGattServer? = null
    @Volatile private var device: BluetoothDevice? = null
    @Volatile private var subscribed = false
    @Volatile private var mtu = 23
    @Volatile private var key: ByteArray = ByteArray(0)
    @Volatile var status = "off"; private set
    private var toPc: BluetoothGattCharacteristic? = null
    private val asm = BleProto.Assembler()
    private val ids = AtomicInteger(1)
    private val waiting = ConcurrentHashMap<Int, LinkedBlockingQueue<ByteArray>>()
    private val sent = Semaphore(1) // um "notify" por vez: o próximo só depois do onNotificationSent
    private val sendLock = Any()
    @Volatile private var keepalive: Thread? = null

    fun permitted(ctx: Context): Boolean = Build.VERSION.SDK_INT < 31 || listOf(Manifest.permission.BLUETOOTH_ADVERTISE, Manifest.permission.BLUETOOTH_CONNECT)
        .all { ctx.checkSelfPermission(it) == PackageManager.PERMISSION_GRANTED }

    fun ready() = device != null && subscribed && server != null

    private val advCb = object : AdvertiseCallback() {
        override fun onStartFailure(errorCode: Int) { status = "error:$errorCode" }
    }

    /** Liga (anúncio + servidor GATT). Chamado pelo serviço de notificações e pela tela. */
    @Synchronized
    fun start(ctx: Context) {
        val p = Prefs(ctx)
        if (!p.bleOn || !p.paired || !permitted(ctx) || server != null) return
        val bm = ctx.getSystemService(BluetoothManager::class.java) ?: return
        val adapter = bm.adapter ?: run { status = "off"; return }
        if (!adapter.isEnabled) { status = "bt-off"; return }
        val adv = adapter.bluetoothLeAdvertiser ?: run { status = "no-adv"; return }
        key = BleProto.key(p.token)
        val app = ctx.applicationContext
        val s = bm.openGattServer(app, callback(app)) ?: return
        val svc = BluetoothGattService(BleProto.SERVICE, BluetoothGattService.SERVICE_TYPE_PRIMARY)
        val pc = BluetoothGattCharacteristic(BleProto.TO_PC, BluetoothGattCharacteristic.PROPERTY_NOTIFY, BluetoothGattCharacteristic.PERMISSION_READ)
        pc.addDescriptor(BluetoothGattDescriptor(CCCD, BluetoothGattDescriptor.PERMISSION_READ or BluetoothGattDescriptor.PERMISSION_WRITE))
        val phone = BluetoothGattCharacteristic(
            BleProto.TO_PHONE,
            BluetoothGattCharacteristic.PROPERTY_WRITE_NO_RESPONSE or BluetoothGattCharacteristic.PROPERTY_WRITE,
            BluetoothGattCharacteristic.PERMISSION_WRITE,
        )
        svc.addCharacteristic(pc)
        svc.addCharacteristic(phone)
        s.addService(svc)
        toPc = pc
        server = s
        val settings = AdvertiseSettings.Builder()
            .setAdvertiseMode(AdvertiseSettings.ADVERTISE_MODE_BALANCED)
            .setTxPowerLevel(AdvertiseSettings.ADVERTISE_TX_POWER_MEDIUM)
            .setConnectable(true).setTimeout(0).build()
        // só o serviço no anúncio: o nome do celular não vai para o ar
        val data = AdvertiseData.Builder().setIncludeDeviceName(false).addServiceUuid(ParcelUuid(BleProto.SERVICE)).build()
        try { adv.startAdvertising(settings, data, advCb); status = "waiting" } catch (_: Exception) { status = "error" }
        startKeepalive(app)
    }

    @Synchronized
    fun stop(ctx: Context) {
        try { ctx.getSystemService(BluetoothManager::class.java)?.adapter?.bluetoothLeAdvertiser?.stopAdvertising(advCb) } catch (_: Exception) { }
        try { server?.close() } catch (_: Exception) { }
        server = null; device = null; subscribed = false; status = "off"
        keepalive?.interrupt(); keepalive = null
        waiting.values.forEach { it.offer(ByteArray(0)) }
    }

    private fun callback(ctx: Context) = object : BluetoothGattServerCallback() {
        override fun onConnectionStateChange(d: BluetoothDevice, st: Int, newState: Int) {
            if (newState == BluetoothProfile.STATE_CONNECTED) { device = d; status = "connected" }
            else if (d == device) { device = null; subscribed = false; mtu = 23; status = "waiting"; waiting.values.forEach { it.offer(ByteArray(0)) } }
        }

        override fun onMtuChanged(d: BluetoothDevice, m: Int) { mtu = m }

        override fun onDescriptorWriteRequest(d: BluetoothDevice, reqId: Int, desc: BluetoothGattDescriptor, prepared: Boolean, needs: Boolean, offset: Int, value: ByteArray?) {
            if (desc.uuid == CCCD) { subscribed = value?.firstOrNull()?.toInt() == 1; if (subscribed) status = "on" }
            if (needs) server?.sendResponse(d, reqId, BluetoothGatt.GATT_SUCCESS, 0, null)
        }

        override fun onCharacteristicWriteRequest(d: BluetoothDevice, reqId: Int, c: BluetoothGattCharacteristic, prepared: Boolean, needs: Boolean, offset: Int, value: ByteArray?) {
            if (needs) server?.sendResponse(d, reqId, BluetoothGatt.GATT_SUCCESS, 0, null)
            if (c.uuid != BleProto.TO_PHONE || value == null) return
            val (id, msg) = asm.feed(value) ?: return
            waiting[id]?.offer(msg)
        }

        override fun onNotificationSent(d: BluetoothDevice, st: Int) { sent.release() }
    }

    @Suppress("DEPRECATION")
    private fun notify(frame: ByteArray): Boolean {
        val s = server ?: return false
        val d = device ?: return false
        val c = toPc ?: return false
        if (!sent.tryAcquire(5, TimeUnit.SECONDS)) sent.drainPermits() // perdeu um aviso: segue
        val ok = try {
            if (Build.VERSION.SDK_INT >= 33) s.notifyCharacteristicChanged(d, c, false, frame) == BluetoothGatt.GATT_SUCCESS
            else { c.value = frame; s.notifyCharacteristicChanged(d, c, false) }
        } catch (_: Exception) { false }
        if (!ok) sent.release() // não saiu: o onNotificationSent não vem
        return ok
    }

    /** Um pedido HTTP pelo túnel. Mesmo formato de resposta da Api (código e corpo). */
    @Throws(IOException::class)
    fun request(method: String, path: String, headers: Map<String, String>, body: ByteArray?, timeoutMs: Int): Api.Res {
        if (!ready()) throw IOException("Bluetooth sem o computador")
        val id = ids.getAndIncrement() and 0xffff
        val q = LinkedBlockingQueue<ByteArray>(1)
        waiting[id] = q
        try {
            val rq = JSONObject().put("m", method).put("p", path).put("h", JSONObject(headers as Map<*, *>))
            if (body != null) rq.put("b", Base64.encodeToString(body, Base64.NO_WRAP))
            val blob = BleProto.seal(key, 'P', rq.toString().toByteArray(Charsets.UTF_8))
            synchronized(sendLock) {
                for (f in BleProto.chunks(id, blob, mtu - 3)) if (!notify(f)) throw IOException("Bluetooth caiu")
            }
            val got = q.poll(timeoutMs.toLong() + 5_000, TimeUnit.MILLISECONDS) ?: throw IOException("O computador não respondeu pelo Bluetooth")
            if (got.isEmpty()) throw IOException("Bluetooth caiu")
            val res = JSONObject(String(BleProto.open(key, 'C', got) ?: throw IOException("Resposta que não abriu"), Charsets.UTF_8))
            val b = Base64.decode(res.optString("b"), Base64.DEFAULT)
            return Api.Res(res.optInt("s", 500), String(b, Charsets.UTF_8))
        } finally {
            waiting.remove(id)
        }
    }

    /** Sinal a cada 30 s: a Ponte larga a conexão depois de 90 s sem nada. */
    private fun startKeepalive(ctx: Context) {
        if (keepalive?.isAlive == true) return
        keepalive = Thread {
            while (server != null) {
                try { Thread.sleep(30_000) } catch (_: InterruptedException) { return@Thread }
                if (!ready()) continue
                val p = Prefs(ctx)
                try { request("GET", "/api/ping", mapOf("X-NT-Token" to p.token, "X-NT-Session" to p.session), null, 10_000) } catch (_: Exception) { }
            }
        }.apply { isDaemon = true; name = "neurotab-ble"; start() }
    }
}
