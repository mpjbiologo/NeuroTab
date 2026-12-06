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
import android.os.Handler
import android.os.Looper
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
    /** O último problema, em português (0.9.7.8): aparece no app abaixo do estado. */
    @Volatile var lastError = ""; private set
    @Volatile private var app: Context? = null
    private val connected = ConcurrentHashMap.newKeySet<String>()
    private val main = Handler(Looper.getMainLooper())
    private val advSettings = AdvertiseSettings.Builder()
        .setAdvertiseMode(AdvertiseSettings.ADVERTISE_MODE_BALANCED)
        .setTxPowerLevel(AdvertiseSettings.ADVERTISE_TX_POWER_MEDIUM)
        .setConnectable(true).setTimeout(0).build()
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
        override fun onStartSuccess(settingsInEffect: AdvertiseSettings?) { if (status.startsWith("error")) status = "waiting" }
        override fun onStartFailure(errorCode: Int) {
            if (errorCode == ADVERTISE_FAILED_ALREADY_STARTED) return // já estava anunciando: tudo certo
            status = "error:$errorCode"
            lastError = advError(errorCode)
        }
    }

    /** Códigos do AdvertiseCallback em palavras. */
    fun advError(code: Int): String = when (code) {
        AdvertiseCallback.ADVERTISE_FAILED_DATA_TOO_LARGE -> "O anúncio ficou grande demais para este celular"
        AdvertiseCallback.ADVERTISE_FAILED_TOO_MANY_ADVERTISERS -> "Outros apps estão usando todos os anúncios Bluetooth do celular"
        AdvertiseCallback.ADVERTISE_FAILED_INTERNAL_ERROR -> "O Bluetooth do celular recusou o anúncio (erro interno): desligue e ligue o Bluetooth"
        AdvertiseCallback.ADVERTISE_FAILED_FEATURE_UNSUPPORTED -> "Este celular não consegue anunciar pelo Bluetooth"
        else -> "Não deu para anunciar (erro $code)"
    }

    /** Anuncia de novo (o Android para o anúncio quando um computador conecta, e não volta sozinho). */
    private fun advertise() {
        val c = app ?: return
        if (server == null) return
        val adv = c.getSystemService(BluetoothManager::class.java)?.adapter?.bluetoothLeAdvertiser ?: run { status = "no-adv"; return }
        // só o serviço no anúncio: o nome do celular não vai para o ar
        val data = AdvertiseData.Builder().setIncludeDeviceName(false).addServiceUuid(ParcelUuid(BleProto.SERVICE)).build()
        try { adv.stopAdvertising(advCb) } catch (_: Exception) { }
        advertised = true
        try { adv.startAdvertising(advSettings, data, advCb) } catch (e: Exception) { status = "error"; lastError = "Não deu para anunciar: ${e.message ?: e.javaClass.simpleName}" }
    }

    /** Liga (anúncio + servidor GATT). Chamado pelo serviço de notificações e pela tela. */
    @Synchronized
    fun start(ctx: Context) {
        val p = Prefs(ctx)
        if (!p.bleOn || !p.paired || !permitted(ctx) || server != null) return
        val bm = ctx.getSystemService(BluetoothManager::class.java) ?: return
        val adapter = bm.adapter ?: run { status = "off"; return }
        if (!adapter.isEnabled) { status = "bt-off"; return }
        if (adapter.bluetoothLeAdvertiser == null) { status = "no-adv"; return }
        key = BleProto.key(p.token)
        val app = ctx.applicationContext
        this.app = app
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
        status = "waiting"
        // anuncia só depois que o Android registrou o serviço (onServiceAdded); se o aviso não vier, anuncia mesmo assim
        main.postDelayed({ if (server === s && !advertised) advertise() }, 2_000)
        startKeepalive(app)
    }

    @Synchronized
    fun stop(ctx: Context) {
        try { ctx.getSystemService(BluetoothManager::class.java)?.adapter?.bluetoothLeAdvertiser?.stopAdvertising(advCb) } catch (_: Exception) { }
        try { server?.close() } catch (_: Exception) { }
        server = null; device = null; subscribed = false; status = "off"; connected.clear(); lastError = ""; advertised = false
        main.removeCallbacksAndMessages(null)
        keepalive?.interrupt(); keepalive = null
        waiting.values.forEach { it.offer(ByteArray(0)) }
    }

    @Volatile private var advertised = false

    private fun callback(ctx: Context) = object : BluetoothGattServerCallback() {
        override fun onServiceAdded(st: Int, service: BluetoothGattService?) {
            if (st == BluetoothGatt.GATT_SUCCESS) advertise()
            else { status = "error"; lastError = "O Android não registrou o serviço Bluetooth da NeuroTab (erro $st)" }
        }

        override fun onConnectionStateChange(d: BluetoothDevice, st: Int, newState: Int) {
            if (newState == BluetoothProfile.STATE_CONNECTED) {
                connected.add(d.address)
                if (!subscribed) status = "connected"
                // 0.9.7.8: um computador que conecta e não termina em 20 s não pode travar o app em "Conectando…"
                main.postDelayed({
                    if (server != null && !(subscribed && device == d) && connected.contains(d.address)) {
                        lastError = "Um computador conectou, mas não terminou a ligação em 20 s. O app voltou a anunciar."
                        if (!subscribed) status = "waiting"
                        advertise()
                    }
                }, 20_000)
            } else {
                connected.remove(d.address)
                if (d == device) {
                    device = null; subscribed = false; mtu = 23
                    lastError = "A ligação com o computador caiu. O app voltou a anunciar."
                    waiting.values.forEach { it.offer(ByteArray(0)) }
                }
                if (!subscribed) status = "waiting"
                advertise() // o Android não volta a anunciar sozinho
            }
        }

        override fun onMtuChanged(d: BluetoothDevice, m: Int) { mtu = m }

        override fun onDescriptorWriteRequest(d: BluetoothDevice, reqId: Int, desc: BluetoothGattDescriptor, prepared: Boolean, needs: Boolean, offset: Int, value: ByteArray?) {
            if (desc.uuid == CCCD) {
                val on = value?.firstOrNull()?.toInt() == 1
                if (on) { device = d; subscribed = true; status = "on"; lastError = "" } // quem pede os avisos é a Ponte
                else if (d == device) { subscribed = false; status = "waiting" }
            }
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
