from base.domain.accounts import devices
from base.domain.chat import chats, messages, socket
from base.domain.email import mail
from base.domain.localization import bundle
from base.domain.notifications import inbox

modules = (bundle, inbox, chats, messages, socket, devices, mail)
