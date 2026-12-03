package com.neurotab.connect

/** Sugestão inicial na escolha dos apps de banco (a pessoa marca e desmarca o que quiser). */
object Banks {
    private val pkgs = listOf(
        "com.nu.production", "com.itau", "br.com.itau", "com.itau.iti", "com.bradesco", "br.com.bradesco", "br.com.bb.android", "br.com.bb.ourocard",
        "br.com.gabba.Caixa", "br.gov.caixa.tem", "br.com.caixa", "com.santander.app", "br.com.santander", "br.com.intermedium", "com.c6bank.app",
        "com.mercadopago.wallet", "com.picpay", "br.com.uol.ps.myaccount", "br.com.neon", "com.btg.pactual", "br.com.xp", "com.xpi.banking",
        "br.com.original", "br.com.bancopan", "br.com.digio", "br.com.willbank", "br.com.agibank", "br.com.bancobmg", "br.com.safra",
        "br.com.sicoob", "br.com.sicredi", "br.com.banrisul", "br.com.brb", "br.com.banestes", "br.gov.bnb", "br.com.cora", "co.stone",
        "br.com.ton", "io.cloudwalk.infinitepay", "com.recarga.recarga", "com.ame.digital", "br.com.superdigital", "com.nomadglobal",
        "com.transferwise", "br.com.portoseguro.cartoes", "br.com.portobank", "br.com.credicard", "br.com.carrefour.cartaocarrefour",
    )
    private val words = Regex("""(?i)\b(banco|bank|nubank|ita[uú]|bradesco|caixa|santander|inter|c6|mercado pago|picpay|pagbank|neon|btg|sicoob|sicredi|banrisul|digio|will|agibank|bmg|safra|cart[oõ]es|carteira|pay)\b""")

    fun likely(pkg: String, label: String): Boolean =
        pkgs.any { pkg == it || pkg.startsWith("$it.") } || words.containsMatchIn(label)
}
