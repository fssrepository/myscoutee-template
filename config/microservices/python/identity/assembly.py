from base.domain.accounts import editor, lifecycle, location, session
from base.domain.accounts.purge import purge
from base.domain.accounts.warning import warnings
from base.domain.integrations import clients, events
from base.domain.notifications.delivery import deliver
from base.domain.platform import configuration, email_secrets, tls, updates
from domain.accounts import realtime
from domain.showcase import cards

modules = (configuration, tls, updates, email_secrets, location, session, editor, lifecycle, realtime, clients, cards)


def jobs(app):
    return {
        "account-purge": purge,
        "notification-outbox": deliver,
        "integration-webhooks": events.deliver,
        "account-deletion-warning": lambda db, demo, at: warnings(db, demo, at, app.state.catalogs[db]),
    }
