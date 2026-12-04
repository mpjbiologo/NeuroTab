# NeuroTab Connect: o WorkManager cria o SendWorker pelo nome da classe.
-keep class com.neurotab.connect.SendWorker { <init>(...); }
-keep class com.neurotab.connect.BankNotificationService
# 0.9.7.1: os outros trabalhos em segundo plano
-keep class com.neurotab.connect.FetchWorker { <init>(...); }
-keep class com.neurotab.connect.UpdateWorker { <init>(...); }
