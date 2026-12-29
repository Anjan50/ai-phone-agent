"""Every fixed line the system speaks or texts, in English and Spanish."""
from datetime import date

from .business import money, spoken_time
from .db import Booking, Business, Order

PHRASES = {
    "filler": {"en": "One moment, please.", "es": "Un momento, por favor."},
    "read_back": {"en": "Let me read that back: {}. Is that right?", "es": "Le confirmo: {}. ¿Es correcto?"},
    "transfer": {"en": "Let me get someone who can help with that. One moment.",
                 "es": "Permítame comunicarle con alguien que le pueda ayudar. Un momento."},
    "goodbye": {"en": "Thank you for calling. Goodbye!", "es": "Gracias por llamar. ¡Hasta luego!"},
    "still_there": {"en": "Are you still there?", "es": "¿Sigue ahí?"},
    "idle_bye": {"en": "I can't hear you, so I'll let you go. Please call back any time. Goodbye!",
                 "es": "No le escucho, así que voy a terminar la llamada. Llámenos cuando guste. ¡Hasta luego!"},
    "time_up": {"en": "I'm sorry, I have to wrap up now. Please call us back if you need anything else. Goodbye!",
                "es": "Disculpe, tengo que terminar la llamada. Llámenos de nuevo si necesita algo más. ¡Hasta luego!"},
    "trouble_transfer": {"en": "I'm sorry, I'm having some trouble. Let me get someone to help you.",
                         "es": "Disculpe, tengo un problema técnico. Permítame comunicarle con alguien."},
    "trouble_end": {"en": "I'm sorry, I'm having technical trouble. Please call back in a few minutes. Goodbye.",
                    "es": "Disculpe, tengo un problema técnico. Por favor llame de nuevo en unos minutos. Hasta luego."},
    "no_staff": {"en": "I'm sorry, no one could pick up just now. Can I take a message for them?",
                 "es": "Lo siento, nadie pudo contestar en este momento. ¿Quiere dejar un mensaje?"},
}
LANGUAGE_NAMES = {"en": "English", "es": "Spanish"}
_DAYS = {"en": ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"],
         "es": ["lunes", "martes", "miércoles", "jueves", "viernes", "sábado", "domingo"]}
_MONTHS = {"en": ["January", "February", "March", "April", "May", "June", "July", "August",
                  "September", "October", "November", "December"],
           "es": ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto",
                  "septiembre", "octubre", "noviembre", "diciembre"]}


def say(key: str, lang: str) -> str:
    return PHRASES[key][lang]


def notices(b: Business, lang: str) -> str:
    """Automated-assistant disclosure and recording notice, where the business has them on."""
    return " ".join(x for x in (b.ai_disclosure.get(lang), b.recording_notice.get(lang)) if x)


def greeting(b: Business, lang: str, returning: bool) -> str:
    n = notices(b, lang)
    if lang == "es":
        hello = f"Gracias por llamar a {b.name}." + (" ¡Qué gusto saludarle de nuevo!" if returning else "")
        return " ".join(x for x in (hello, n, "¿En qué le puedo ayudar?") if x)
    hello = f"Thank you for calling {b.name}." + (" Good to hear from you again!" if returning else "")
    return " ".join(x for x in (hello, n, "How can I help?") if x)


def date_text(d: date, lang: str) -> str:
    day, month = _DAYS[lang][d.weekday()], _MONTHS[lang][d.month - 1]
    return f"{day} {d.day} de {month}" if lang == "es" else f"{day}, {month} {d.day}"


def booking_text(business_type: str, k: Booking, lang: str) -> str:
    """One line describing a booking; used for read-back, texts and the dashboard."""
    n = k.party_size_or_nights
    when = date_text(k.date, lang)
    if business_type == "restaurant":
        parts = ([f"{when} a las {spoken_time(k.time)}", f"{n} persona{'s' * (n != 1)}"] if lang == "es"
                 else [f"{when} at {spoken_time(k.time)}", f"party of {n}"])
    else:
        parts = ([f"llegada {when}", f"{n} noche{'s' * (n != 1)}"] if lang == "es"
                 else [f"arriving {when}", f"{n} night{'s' * (n != 1)}"])
        if k.time:
            parts.append((f"hacia las {spoken_time(k.time)}" if lang == "es" else f"around {spoken_time(k.time)}"))
        if k.guests:
            parts.append(f"{k.guests} {'huésped' if lang == 'es' else 'guest'}"
                         f"{('es' if lang == 'es' else 's') if k.guests != 1 else ''}")
        if k.room_type:
            parts.append(k.room_type)
    parts.append(("a nombre de " if lang == "es" else "under ") + k.guest_name)
    if k.special_requests:
        parts.append(("petición: " if lang == "es" else "request: ") + k.special_requests)
    return ", ".join(parts)


def order_text(o: Order, lang: str) -> str:
    items = ", ".join(f"{x['qty']} {x['name']}" + (f" ({x['note']})" if x["note"] else "") for x in o.items)
    total, at = money(sum(x["qty"] * x["price"] for x in o.items)), spoken_time(o.time)
    if lang == "es":
        return f"{items}, total {total} más impuestos, para recoger a las {at}, a nombre de {o.name}, se paga al recoger"
    return f"{items}, total {total} plus tax, pickup at {at}, under {o.name}, paid at pickup"


def order_sms(b: Business, o: Order, lang: str) -> str:
    if lang == "es":
        return f"{b.name}: pedido {o.number}. {order_text(o, lang)}. ¿Cambios? Llame al {b.phone_number}."
    return f"{b.name}: order {o.number}. {order_text(o, lang)}. Changes? Call {b.phone_number}."


def confirmation_sms(b: Business, k: Booking, lang: str) -> str:
    details = booking_text(b.type, k, lang)
    if lang == "es":
        return f"{b.name}: reserva confirmada. {details}. ¿Cambios? Llame al {b.phone_number}."
    return f"{b.name}: your booking is confirmed. {details}. Changes? Call {b.phone_number}."
