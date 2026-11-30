"""Builds index.html (English) and es/index.html (Spanish) from template.html.

Edit the text below, then run from the gabs-site folder:
    python3 _build/build.py
Party details (date, time, address, gifts) live in config.js, not here.
"""
import pathlib, re

HERE = pathlib.Path(__file__).resolve().parent
SITE = HERE.parent

TEXT = {
    "en": {
        "lang": "en", "root": "", "altHref": "es/", "altLang": "es", "altLabel": "Versión en español", "altShort": "ES",
        "title": "Gabs' birthday", "description": "Join us for a night under the stars to celebrate Gabs.",
        "splashTitle": "You're invited", "splashText": "Turn up the volume. This invitation comes with a soundtrack.",
        "splashButton": "Open the invitation", "splashSilent": "Enter without music",
        "navLabel": "Sections", "navDetails": "Details", "navLocation": "Location", "navGifts": "Gifts", "navWall": "Notes",
        "musicLabel": "Play or pause music",
        "heroKicker": "Join me for a celebration of life", "heroTitle": "The Art of<br>Growing Older", "heroBash": "Gab's 28<sup>th</sup> Bday Bash", "heroButton": "RSVP", "scrollLabel": "Scroll down",
        "phDate": "Date to be announced", "phTime": "Time TBA",
        "phVenue": "Venue name", "phAddress": "Address to be announced",
        "tagline": "A night under the stars, with good music, great food and the people she loves most",
        "detailsTitle": "The Details", "detailsEyebrow": "Save the Date",
        "cardDate": "Date", "cardTime": "Arrival", "cardDress": "Dress Code", "dressLink": "See the inspiration", "untilWord": "until",
        "addCal": "Add to my calendar",
        "countdownTitle": "The Countdown Is On", "countdownButton": "Count me in",
        "locationEyebrow": "Where We'll Be", "mapTitle": "Map to the party",
        "giftsTitle": "Wish List", "giftsEyebrow": "Only If You'd Like",
        "giftsText": "Having you there is the best gift of all. But if you'd like to bring a little something, here are a few things she's been dreaming of.",
        "giftsButton": "Elfster wish list", "giftsButton2": "Amazon registry",
        "rsvpEyebrow": "Kindly Reply By",
        "fName": "Your name", "fAttending": "Will you join us?", "yes": "Yes, I'll be there!", "no": "Sadly, I can't make it",
        "fGuests": "How many people are coming with you?", "fNote": "Anything we should know?",
        "fNotePh": "Allergies, a favorite song, or just a hello…", "rsvpButton": "Send my RSVP",
        "rsvpThanksTitle": "Thank You!", "rsvpThanksText": "We got your answer. We can't wait to see you!",
        "songsTitle": "Request a Song", "songsEyebrow": "One Per Guest, So Make It Count",
        "fSong": "Song", "fArtist": "Artist", "songButton": "Add to the playlist",
        "songThanks": "Your song made the playlist. See you on the dance floor!",
        "songListLabel": "Requested songs",
        "wallTitle": "Leave Her a Note", "wallEyebrow": "For the Birthday Girl",
        "fMessage": "Your message", "fMessagePh": "Write something sweet…", "wallButton": "Pin it to the wall",
        "footerLove": "Made with love by Ksimerito", "seeYou": "See you there",
    },
    "es": {
        "lang": "es", "root": "../", "altHref": "../", "altLang": "en", "altLabel": "English version", "altShort": "EN",
        "title": "Cumpleaños de Gabs", "description": "Acompáñanos a celebrar el cumpleaños de Gabs bajo las estrellas.",
        "splashTitle": "Tienes una invitación", "splashText": "Sube el volumen: esta invitación viene con banda sonora.",
        "splashButton": "Abrir la invitación", "splashSilent": "Entrar sin música",
        "navLabel": "Secciones", "navDetails": "Detalles", "navLocation": "Ubicación", "navGifts": "Regalos", "navWall": "Mensajitos",
        "musicLabel": "Reproducir o pausar la música",
        "heroKicker": "Acompáñame a celebrar la vida", "heroTitle": "El arte de<br>cumplir años", "heroBash": "El fiestón de los 28 de Gabs", "heroButton": "Confirmar", "scrollLabel": "Bajar",
        "phDate": "Fecha por anunciar", "phTime": "Hora por anunciar",
        "phVenue": "Nombre del lugar", "phAddress": "Dirección por anunciar",
        "tagline": "Una noche bajo las estrellas, con buena música, buena comida y la gente que más quiere",
        "detailsTitle": "Los detalles", "detailsEyebrow": "Separa la fecha",
        "cardDate": "Fecha", "cardTime": "Llegada", "cardDress": "Código de vestimenta", "dressLink": "Ver la inspiración", "untilWord": "hasta las",
        "addCal": "Agregar a mi calendario",
        "countdownTitle": "Ya empezó la cuenta regresiva", "countdownButton": "¡Cuenta conmigo!",
        "locationEyebrow": "Dónde nos vemos", "mapTitle": "Mapa de la fiesta",
        "giftsTitle": "Lista de deseos", "giftsEyebrow": "Solo si quieres",
        "giftsText": "Tu presencia es el mejor regalo. Pero si quieres traerle un detallito, aquí tienes algunas cosas con las que sueña.",
        "giftsButton": "Lista en Elfster", "giftsButton2": "Registro en Amazon",
        "rsvpEyebrow": "Confirma antes del",
        "fName": "Tu nombre", "fAttending": "¿Nos acompañas?", "yes": "¡Sí, ahí estaré!", "no": "Esta vez no podré",
        "fGuests": "¿Cuántas personas vienen contigo?", "fNote": "¿Algo que debamos saber?",
        "fNotePh": "Alergias, tu canción favorita o simplemente un saludo…", "rsvpButton": "Enviar mi respuesta",
        "rsvpThanksTitle": "¡Gracias!", "rsvpThanksText": "Recibimos tu respuesta. ¡Te esperamos!",
        "songsTitle": "Pide tu canción", "songsEyebrow": "Solo una por persona, así que elige bien",
        "fSong": "Canción", "fArtist": "Artista", "songButton": "Agregar a la playlist",
        "songThanks": "Tu canción ya está en la playlist. ¡Nos vemos en la pista!",
        "songListLabel": "Canciones pedidas",
        "wallTitle": "Déjale un mensajito", "wallEyebrow": "Para la cumpleañera",
        "fMessage": "Tu mensaje", "fMessagePh": "Escribe algo bonito…", "wallButton": "Pegarlo en el muro",
        "footerLove": "Hecho con amor por Ksimerito", "seeYou": "Nos vemos allí",
    },
}

template = (HERE / "template.html").read_text(encoding="utf-8")
# Cache-busting version: changes whenever styles, scripts or config change,
# so returning guests never mix a new page with old cached files.
import hashlib
VER = hashlib.sha1(b"".join((SITE / f).read_bytes() for f in ("styles.css", "config.js", "main.js"))).hexdigest()[:8]
# Public address of the live site, used for link previews (WhatsApp, iMessage...),
# which need absolute URLs.
SITE_URL = "https://davjvo.github.io/GabsBday/"
for _lang, _t in TEXT.items():
    _t["ver"] = VER
    _t["siteUrl"] = SITE_URL
    _t["pageUrl"] = SITE_URL + ("" if _lang == "en" else "es/")
    _t["ogLocale"] = "en_US" if _lang == "en" else "es_DO"
keys = set(re.findall(r"\{\{(\w+)\}\}", template))
for lang, t in TEXT.items():
    missing = keys - t.keys()
    if missing:
        raise SystemExit(f"{lang}: missing text for {sorted(missing)}")
    html = re.sub(r"\{\{(\w+)\}\}", lambda m: t[m.group(1)], template)
    out = SITE / ("index.html" if lang == "en" else "es/index.html")
    out.parent.mkdir(exist_ok=True)
    out.write_text(html, encoding="utf-8")
    print("wrote", out.relative_to(SITE))
