import assert from 'node:assert/strict';
import { launchChromeBrowser } from '@fssrepository/myscoutee-e2e/functional/ui/lib/chrome-cdp.mjs';
import { assertUi } from '../entry/assert.mjs';
import { openConversation, messageAction, assertMessageTools } from './assert.mjs';
const browser=await launchChromeBrowser({baseUrl:process.env.E2E_LOCAL_BASE_URL??'http://127.0.0.1:4200'});
const page=await browser.newPage();
const text='Local saved message '+Date.now(), edited=text+' edited', reply='Local peer reply '+Date.now();
let messageId;
async function sendMessage(value) {
  await page.fillVisible('.chat-compose-box textarea', value);
  await page.clickVisible('.chat-send-btn');
  await page.waitForText(value);
}

async function assertDeleted() {
  const row = `[data-chat-message-id="${messageId}"]`;
  await page.waitForSelector(row + ' .chat-line-deleted');
  for (const selector of ['.chat-pin-badge', '.chat-reaction-summary', '.chat-reader', '.chat-edited-label']) {
    assert.equal(await page.isSelectorVisible(row + ' ' + selector), false);
  }
}
try{
 await assertUi({page,local:true,memberReady:async()=>{
  await openConversation(page,'Sam Taylor');await page.waitForText('Welcome to Templates. This is a saved conversation.');
  await sendMessage(text);
  messageId=await page.evaluate(text=>[...document.querySelectorAll('[data-chat-message-id]')].find(node=>node.innerText.includes(text))?.getAttribute('data-chat-message-id'),text);
  assert.ok(messageId);await messageAction(page,messageId,'edit');
  await sendMessage(edited);
  await assertMessageTools(page,messageId);
  assert.equal(await page.evaluate(()=>document.querySelector('[data-guide-control="chat-call"]').disabled),true);
  await page.navigate('/home?page=chat');await page.waitForText('Sam Taylor');await page.clickByText('single-row article','Sam Taylor');await page.waitForText(edited);await page.waitForSelector(`[data-chat-message-id="${messageId}"] .chat-pin-badge`);await page.waitForSelector(`[data-chat-message-id="${messageId}"] .chat-reaction-summary`);
 }});
 await assertUi({page,local:true,consentExpected:false,actorId:'100000000000000000000002',actorName:'Sam Taylor',memberReady:async()=>{
  await openConversation(page,'Alex Morgan');await page.waitForText(edited);
  assert.equal(await page.isSelectorVisible(`[data-chat-message-id="${messageId}"] button[aria-label="Edit"]`),false);
  await messageAction(page,messageId,'reply');
  await sendMessage(reply);
 }});
 await assertUi({page,local:true,consentExpected:false,memberReady:async()=>{
  await openConversation(page,'Sam Taylor');await page.waitForText(reply);await page.waitForText(edited);
  await page.waitForSelector(`[data-chat-message-id="${messageId}"] .chat-reader`);
  await page.waitForSelector('.chat-message-reply-context');await messageAction(page,messageId,'unsend');await assertDeleted();
  await page.navigate('/home?page=chat');await page.waitForText('Sam Taylor');await page.clickByText('single-row article','Sam Taylor');await assertDeleted();
 }});
 console.log('PASS local chat send/edit/reply/pin/reaction/read/delete/reload and both participant histories; no backend requests');
}catch(error){console.error(error.stack);console.error(JSON.stringify({errors:page.consoleMessages.filter(message=>message.type==='error'),text:await page.evaluate(()=>document.body.innerText.slice(0,2500))}));process.exitCode=1;}
finally{await page.close();await browser.close();}
