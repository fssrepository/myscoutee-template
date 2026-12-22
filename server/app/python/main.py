import os

import uvicorn
from base.common.bootstrap import ResponseHeaders, concurrency, health, lifespan
from base.domain.accounts import devices, editor, lifecycle, location, realtime, session
from base.domain.accounts.purge import purge
from base.domain.accounts.warning import warnings
from base.domain.chat import chats, messages, socket
from base.domain.email import mail
from base.domain.help import consents, documents
from base.domain.integrations import clients, events
from base.domain.localization import bundle
from base.domain.media import assets
from base.domain.media.deletion import delete_batch
from base.domain.notifications import inbox
from base.domain.notifications.delivery import deliver
from base.domain.platform import configuration, email_secrets, tls, updates
from domain.showcase import cards
from starlette.applications import Starlette
from starlette.middleware import Middleware
from starlette.routing import Route

modules = (
    configuration,
    tls,
    updates,
    email_secrets,
    location,
    session,
    editor,
    lifecycle,
    realtime,
    clients,
    cards,
    bundle,
    inbox,
    chats,
    messages,
    socket,
    devices,
    mail,
    documents,
    consents,
    assets,
)
app = Starlette(
    lifespan=lifespan,
    middleware=[Middleware(ResponseHeaders)],
    routes=[Route("/health", health), *[route for module in modules for route in module.routes]],
)


app.state.release_check = updates.check
app.state.jobs = {
    "account-purge": purge,
    "notification-outbox": deliver,
    "integration-webhooks": events.deliver,
    "account-deletion-warning": lambda db, demo, at: warnings(db, demo, at, app.state.catalogs[db]),
    "media-deletion": delete_batch,
}

if __name__ == "__main__":
    uvicorn.run(
        "main:app",
        host=os.getenv("SERVER_ADDRESS", "0.0.0.0"),
        port=int(os.getenv("SERVER_PORT", "8080")),
        workers=concurrency(),
        access_log=False,
        server_header=False,
    )
