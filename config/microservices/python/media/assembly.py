from base.domain.media import assets
from base.domain.media.deletion import delete_batch

modules = (assets,)


def jobs(app):
    return {"media-deletion": delete_batch}
