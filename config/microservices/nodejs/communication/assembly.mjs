import { inbox } from '../../../../base/domain/notifications/inbox.mjs';
import { chats } from '../../../../base/domain/chat/chats.mjs';
import { messages } from '../../../../base/domain/chat/messages.mjs';
import { socket } from '../../../../base/domain/chat/socket.mjs';
import { devices } from '../../../../base/domain/accounts/devices.mjs';
import { mail } from '../../../../base/domain/email/mail.mjs';

export const modules = [inbox, chats, messages, socket, devices, mail];
export const exposeCatalog = true;
