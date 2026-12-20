// "Write a draft" on a lead: the server writes the first email and it waits in Drafts for approval.
import { post } from '../api.js';
import { toast } from '../dom.js';
import { navigate } from '../router.js';

export async function writeDraft(btn) {
  const label = btn.textContent;
  btn.disabled = true;
  btn.textContent = 'Writing…';
  const r = await post(`/api/companies/${encodeURIComponent(btn.dataset.draft)}/draft`, btn.dataset.person ? { prospect_id: btn.dataset.person } : {});
  btn.disabled = false;
  btn.textContent = label;
  if (r && r.success) {
    toast('Draft ready. Approve it to send.');
    navigate(r.outbox_id ? `#draft/${r.outbox_id}` : '#drafts');
  } else {
    toast((r && r.message) || 'Could not write the draft. Try again.');
  }
}
