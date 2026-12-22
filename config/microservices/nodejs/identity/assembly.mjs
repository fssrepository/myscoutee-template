import { sessions } from '../../../../base/domain/accounts/session.mjs';
import { location } from '../../../../base/domain/accounts/location.mjs';
import { configuration } from '../../../../base/domain/platform/configuration.mjs';
import { webhooks } from '../../../../base/domain/integrations/events.mjs';
import { deliver } from '../../../../base/domain/notifications/delivery.mjs';
import { clients } from '../../../../base/domain/integrations/clients.mjs';
import { lifecycle } from '../../../../base/domain/accounts/lifecycle.mjs';
import { editor } from '../../../../base/domain/accounts/editor.mjs';
import { emailSecrets } from '../../../../base/domain/platform/email-secrets.mjs';
import { updates } from '../../../../base/domain/platform/updates.mjs';
import { tls } from '../../../../base/domain/platform/tls.mjs';
import { realtime } from '../../../../base/domain/accounts/realtime.mjs';
import { cards } from '../showcase/cards.mjs';
import { warnings } from '../../../../base/domain/accounts/warning.mjs';
import { purge } from '../../../../base/domain/accounts/purge.mjs';

export const modules = [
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
];
export const jobs = {
  'account-purge': purge,
  'notification-outbox': deliver,
  'integration-webhooks': webhooks,
  'account-deletion-warning': warnings,
};
