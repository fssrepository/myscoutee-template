import { serve } from '../../base/common/bootstrap.mjs';
import { sessions } from '../../base/domain/accounts/session.mjs';
import { location } from '../../base/domain/accounts/location.mjs';
import { documents } from '../../base/domain/help/documents.mjs';
import { configuration } from '../../base/domain/platform/configuration.mjs';
import { localization } from '../../base/domain/localization/bundle.mjs';
import { webhooks } from '../../base/domain/integrations/events.mjs';
import { deliver } from '../../base/domain/notifications/delivery.mjs';
import { inbox } from '../../base/domain/notifications/inbox.mjs';
import { ensureMediaIndexes } from '../../base/domain/chat/indexes.mjs';
import { ensureRuleIndex } from '../../base/domain/notifications/indexes.mjs';
import { chats } from '../../base/domain/chat/chats.mjs';
import { messages } from '../../base/domain/chat/messages.mjs';
import { socket } from '../../base/domain/chat/socket.mjs';
import { clients } from '../../base/domain/integrations/clients.mjs';
import { lifecycle } from '../../base/domain/accounts/lifecycle.mjs';
import { consents } from '../../base/domain/help/consents.mjs';
import { devices } from '../../base/domain/accounts/devices.mjs';
import { assets } from '../../base/domain/media/assets.mjs';
import { editor } from '../../base/domain/accounts/editor.mjs';
import { mail } from '../../base/domain/email/mail.mjs';
import { emailSecrets } from '../../base/domain/platform/email-secrets.mjs';
import { updates, checkReleases } from '../../base/domain/platform/updates.mjs';
import { tls } from '../../base/domain/platform/tls.mjs';
import { realtime } from '../../base/domain/accounts/realtime.mjs';
import { cards } from './domain/showcase/cards.mjs';

import { schedule } from '../../base/domain/notifications/jobs.mjs';
import { warnings } from '../../base/domain/accounts/warning.mjs';
import { purge } from '../../base/domain/accounts/purge.mjs';
import { deleteBatch } from '../../base/domain/media/deletion.mjs';
await serve(async (app) => {
  for (const db of new Set([app.realDB, app.demoDB])) {
    await ensureRuleIndex(db);
    await ensureMediaIndexes(db);
  }
  localization(app, true);
  for (const register of [
    configuration,
    updates,
    emailSecrets,
    tls,
    location,
    sessions,
    editor,
    lifecycle,
    realtime,
    clients,
    cards,
    inbox,
    chats,
    messages,
    socket,
    devices,
    mail,
    documents,
    consents,
    assets,
  ])
    register(app);
  schedule(
    app,
    {
      'account-purge': purge,
      'notification-outbox': deliver,
      'integration-webhooks': webhooks,
      'account-deletion-warning': warnings,
      'media-deletion': deleteBatch,
    },
    checkReleases
  );
});
