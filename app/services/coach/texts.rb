module Coach
  # Texts the server writes itself (not the model): the crisis reply and the fallbacks. One entry per supported locale.
  # Helplines: only numbers that are national and well established are named; everywhere else the user is pointed to the
  # local emergency number (112 in the EU, Turkey and Ukraine) and findahelpline.com, which lists free services by country.
  module Texts
    CRISIS_REPLY = {
      "en" => "I'm really sorry you're going through this, and I'm glad you told me. You deserve support from a real person right now. If you might act on these thoughts or you're in danger, please call your local emergency number now. In the US you can call or text 988 (Suicide & Crisis Lifeline); elsewhere, findahelpline.com lists free, confidential services by country. If you can, reach out to someone you trust and let them know how you're feeling. I'm here to talk, but I'm not a substitute for professional help.",
      "fr" => "Je suis vraiment désolé que tu traverses ça, et je suis content que tu m'en parles. Tu mérites le soutien d'une vraie personne dès maintenant. Si tu risques de passer à l'acte ou si tu es en danger, appelle tout de suite le 112 (ou le 15). En France, le 3114 est le numéro national de prévention du suicide, gratuit et disponible 24h/24 ; ailleurs, findahelpline.com recense des services gratuits et confidentiels par pays. Si tu le peux, parles-en à une personne de confiance. Je reste là pour discuter, mais je ne remplace pas une aide professionnelle.",
      "uk" => "Мені дуже шкода, що тобі зараз так важко, і я радий, що ти мені про це розповів(-ла). Ти заслуговуєш на підтримку живої людини просто зараз. Якщо ти можеш зашкодити собі або перебуваєш у небезпеці, негайно зателефонуй за номером екстреної допомоги 112. Сайт findahelpline.com містить безкоштовні та конфіденційні служби допомоги за країнами. Якщо можеш, поговори з кимось, кому довіряєш. Я поруч, щоб розмовляти, але не замінюю професійної допомоги.",
      "de" => "Es tut mir wirklich leid, dass du das gerade durchmachst, und ich bin froh, dass du es mir sagst. Du verdienst jetzt die Unterstützung eines echten Menschen. Wenn du dir etwas antun könntest oder in Gefahr bist, ruf bitte sofort den Notruf 112 an. In Deutschland ist die Telefonseelsorge kostenlos und rund um die Uhr erreichbar: 0800 111 0 111. Unter findahelpline.com findest du kostenlose, vertrauliche Hilfe in vielen Ländern. Sprich, wenn du kannst, mit jemandem, dem du vertraust. Ich bin zum Reden da, ersetze aber keine professionelle Hilfe.",
      "es" => "Lamento mucho que estés pasando por esto y me alegra que me lo cuentes. Mereces el apoyo de una persona real ahora mismo. Si puedes llegar a hacerte daño o estás en peligro, llama ya al 112. En España, la línea 024 de atención a la conducta suicida es gratuita y funciona las 24 horas; en otros países, findahelpline.com recoge servicios gratuitos y confidenciales. Si puedes, habla con alguien de confianza. Aquí estoy para conversar, pero no sustituyo la ayuda profesional.",
      "it" => "Mi dispiace davvero che tu stia attraversando questo momento, e sono felice che tu me ne abbia parlato. Meriti il sostegno di una persona reale adesso. Se rischi di farti del male o sei in pericolo, chiama subito il 112. Su findahelpline.com trovi servizi gratuiti e riservati divisi per paese. Se puoi, parlane con una persona di cui ti fidi. Io sono qui per ascoltarti, ma non sostituisco un aiuto professionale.",
      "tr" => "Bunları yaşadığın için gerçekten üzgünüm ve bana anlattığın için mutluyum. Şu anda gerçek bir insanın desteğini hak ediyorsun. Kendine zarar verebilecek durumdaysan ya da tehlikedeysen lütfen hemen 112'yi ara. findahelpline.com ülkelere göre ücretsiz ve gizli destek hizmetlerini listeler. Mümkünse güvendiğin biriyle konuş. Seninle konuşmak için buradayım ama profesyonel yardımın yerini tutmam."
    }.freeze

    FALLBACK_REPLY = {
      "en" => "Sorry, I couldn't put a good answer together just now. Could you try again or rephrase?",
      "fr" => "Désolé, je n'ai pas réussi à formuler une bonne réponse. Peux-tu réessayer ou reformuler ?",
      "uk" => "Вибач, зараз не вдалося скласти добру відповідь. Спробуй ще раз або перефразуй.",
      "de" => "Entschuldige, ich konnte gerade keine gute Antwort formulieren. Versuch es bitte noch einmal oder formuliere es anders.",
      "es" => "Lo siento, no he podido darte una buena respuesta ahora. ¿Puedes intentarlo de nuevo o decirlo de otra forma?",
      "it" => "Scusa, non sono riuscito a formulare una buona risposta. Puoi riprovare o riformulare?",
      "tr" => "Üzgünüm, şu an iyi bir cevap oluşturamadım. Tekrar dener misin ya da başka şekilde yazar mısın?"
    }.freeze

    CHECKIN_WEEKLY = {
      "en" => "Another week done! Want to look at how it went and pick one focus for next week?",
      "fr" => "Encore une semaine de passée ! Tu veux regarder comment ça s'est passé et choisir un point de focus pour la semaine prochaine ?",
      "uk" => "Ще один тиждень позаду! Хочеш подивитися, як він минув, і обрати один фокус на наступний?",
      "de" => "Wieder eine Woche geschafft! Wollen wir anschauen, wie sie lief, und einen Schwerpunkt für nächste Woche wählen?",
      "es" => "¡Otra semana más! ¿Quieres ver cómo fue y elegir un foco para la próxima?",
      "it" => "Un'altra settimana è passata! Vuoi vedere com'è andata e scegliere un obiettivo per la prossima?",
      "tr" => "Bir hafta daha bitti! Nasıl geçtiğine bakıp gelecek hafta için tek bir odak seçelim mi?"
    }.freeze

    CHECKIN_MISSED_DAY = {
      "en" => "No pressure about yesterday. Want a quick, easy win today, like a 10-minute walk or logging your next meal?",
      "fr" => "Aucune pression pour hier. Un petit succès facile aujourd'hui, comme 10 minutes de marche ou noter ton prochain repas ?",
      "uk" => "Жодного тиску щодо вчорашнього дня. Хочеш невелику легку перемогу сьогодні: 10 хвилин прогулянки або запис наступного прийому їжі?",
      "de" => "Kein Stress wegen gestern. Wie wäre ein kleiner, leichter Erfolg heute, etwa 10 Minuten Spazierengehen oder deine nächste Mahlzeit eintragen?",
      "es" => "Sin presión por ayer. ¿Un pequeño logro fácil hoy, como caminar 10 minutos o registrar tu próxima comida?",
      "it" => "Nessuna pressione per ieri. Un piccolo successo facile oggi, come 10 minuti di camminata o registrare il prossimo pasto?",
      "tr" => "Dün için baskı yok. Bugün küçük, kolay bir başarıya ne dersin: 10 dakikalık yürüyüş ya da bir sonraki öğününü kaydetmek?"
    }.freeze

    CHECKIN_DAILY = {
      "en" => "Day done! Thanks for logging today. Every entry counts: rest well, and tomorrow we keep going.",
      "fr" => "Journée terminée ! Merci d'avoir noté ta journée. Chaque entrée compte : repose-toi bien, on continue demain.",
      "uk" => "День завершено! Дякую, що записував(-ла) сьогодні. Кожен запис має значення: добре відпочинь, а завтра продовжимо.",
      "de" => "Tag geschafft! Danke fürs Eintragen heute. Jeder Eintrag zählt: ruh dich gut aus, morgen machen wir weiter.",
      "es" => "¡Día completado! Gracias por registrar hoy. Cada registro cuenta: descansa bien y mañana seguimos.",
      "it" => "Giornata finita! Grazie per aver registrato oggi. Ogni voce conta: riposa bene, domani si riparte.",
      "tr" => "Gün tamam! Bugün kayıt girdiğin için teşekkürler. Her kayıt değerli: iyi dinlen, yarın devam ediyoruz."
    }.freeze

    CHECKIN_AFTER_OVERSHOOT = {
      "en" => "Yesterday was a big day, and that's okay: one day doesn't undo your progress. Today is a fresh start, so begin with a glass of water and your usual breakfast.",
      "fr" => "Hier a été une grosse journée, et ce n'est pas grave : un jour n'efface pas tes progrès. Pas de « tant pis » : on repart aujourd'hui avec un verre d'eau et ton petit-déjeuner habituel.",
      "uk" => "Учора був ситний день, і це нормально: один день не перекреслює твій прогрес. Сьогодні новий старт: почни зі склянки води та звичного сніданку.",
      "de" => "Gestern war ein üppiger Tag, und das ist okay: Ein Tag macht deine Fortschritte nicht zunichte. Heute ist ein neuer Start, beginn mit einem Glas Wasser und deinem üblichen Frühstück.",
      "es" => "Ayer fue un día de comer mucho, y no pasa nada: un día no borra tu progreso. Hoy empiezas de nuevo con un vaso de agua y tu desayuno de siempre.",
      "it" => "Ieri è stata una giornata abbondante, e va bene così: un giorno non cancella i tuoi progressi. Oggi si riparte con un bicchiere d'acqua e la tua solita colazione.",
      "tr" => "Dün çok yediğin bir gündü ve sorun değil: tek bir gün ilerlemeni silmez. Bugün yeni bir başlangıç; bir bardak su ve her zamanki kahvaltınla başla."
    }.freeze

    LANGUAGE_NAMES = { "en" => "English", "fr" => "French", "uk" => "Ukrainian", "de" => "German", "es" => "Spanish", "it" => "Italian", "tr" => "Turkish" }.freeze

    def self.crisis_reply(locale) = pick(CRISIS_REPLY, locale)
    def self.fallback_reply(locale) = pick(FALLBACK_REPLY, locale)
    def self.checkin_fallback(kind, locale) = pick({ "weekly" => CHECKIN_WEEKLY, "daily" => CHECKIN_DAILY, "after_overshoot" => CHECKIN_AFTER_OVERSHOOT }.fetch(kind, CHECKIN_MISSED_DAY), locale)
    def self.language_name(locale) = LANGUAGE_NAMES.fetch(locale.to_s, "English")

    def self.pick(table, locale) = table.fetch(locale.to_s) { table.fetch("en") }
    private_class_method :pick
  end
end
