"""Run on an isolated Windows demo host. Does not touch active ward ports."""
from pathlib import Path
import subprocess, sys, time, urllib.request
from playwright.sync_api import sync_playwright
ROOT=Path(__file__).resolve().parents[1]
BASE='http://127.0.0.1:8793'
def available(port):
 try:
  urllib.request.urlopen(f'http://127.0.0.1:{port}/',timeout=.3).close()
  return True
 except Exception:return False
if available(8792) or available(8793):
 raise SystemExit('Close any test relay/proxy on ports 8792 and 8793 before this test.')
host=subprocess.Popen([str(ROOT/'NAYAN.exe'),'-port','8792','-no-open'],cwd=ROOT)
proxy=subprocess.Popen([sys.executable,str(ROOT/'serve.py'),'8793'],cwd=ROOT)
try:
 for _ in range(60):
  if available(8793):break
  time.sleep(.2)
 else:raise RuntimeError('Test host unavailable')
 with sync_playwright() as w:
  b=w.chromium.launch(channel='chrome',headless=True,args=['--mute-audio'])
  p=b.new_page();c=b.new_page();errors=[]
  for page in (p,c):
   page.set_default_timeout(10000)
   page.on('pageerror',lambda e:errors.append(str(e)))
  p.goto(BASE+'/')
  p.wait_for_function('()=>net.online && net.paired')
  p.evaluate("()=>Net.profile({alias:'Release QA',room:'Test',bed:'99',lang:'en',mode:'Touch'})")
  def click(n):p.get_by_role('button',name=n,exact=True).click()
  click('Family')
  click('Speak with someone')
  assert p.get_by_role('button',name='Mother',exact=True).locator('.card-picture').count()==1
  click('Mother')
  assert p.locator('.draft').inner_text()=='I would like to speak with my mother.'
  click('Choose again')
  click('Where it hurts');click('Neck');click('5')
  assert '5 out of 10' in p.locator('.draft').inner_text()
  click('Choose again')
  print('PASS: picture labels, family request and structured pain',flush=True)
  c.goto(BASE+'/care.html')
  code=p.evaluate('Net.code()')['code']
  c.locator('#name').fill('QA Caregiver');c.locator('#code').fill(str(code));c.locator('#pair button').click()
  c.locator('#desk').wait_for(state='visible')
  p.wait_for_function("()=>net.devices.some(d=>d.role!=='patient'&&d.online)")
  c.locator('#chime').click()
  click('Family');click('Speak with someone');click('Mother');click('Confirm & send')
  c.locator('#list').get_by_text('I would like to speak with my mother.',exact=True).wait_for()
  print('PASS: real relay request delivery',flush=True)
  def alarm():
   p.locator('.sos-call').first.click()
   c.locator('#careAlert').wait_for(state='visible')
   p.wait_for_function('()=>!!stopPatientSiren')
  def verify():
   p.locator('#sosState').wait_for(state='hidden');c.locator('#careAlert').wait_for(state='hidden')
   assert p.evaluate('stopPatientSiren===null&&sosTimer===null')
  alarm();p.locator('#sosState .sos-cancel').click();verify()
  alarm();c.locator('#careCancel').click();verify()
  print('PASS: synchronized cancellation from both roles',flush=True)
  assert not errors,errors
  b.close()
 print('ALL RELEASE CHECKS PASS',flush=True)
finally:
 proxy.terminate();host.terminate()
 proxy.wait(timeout=10);host.wait(timeout=10)
