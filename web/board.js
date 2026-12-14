// Each row contains three labels, three literal messages and an illustration key.
// Language order is English, Urdu, Roman Urdu. No free-form translation is inferred.
(() => {
const labels = {}, groups = {};
function group(key,title,...entries) {
  labels[key] = title.split('|');
  groups[key] = entries.map(s => s.split('|'));
}
group('needs','My needs|میری ضرورتیں|Meri zarooratein',
'Water|پانی|Paani|I am thirsty.|مجھے پیاس لگی ہے۔|Mujhe pyaas lagi hai.|water',
'Pain|درد|Dard|I am in pain.|مجھے درد ہو رہا ہے۔|Mujhe dard ho raha hai.|heart',
'Bathroom|غسل خانہ|Ghusl khana|I need the bathroom.|مجھے غسل خانے جانا ہے۔|Mujhe ghusl khanay jana hai.|door',
'Change position|کروٹ بدلیں|Karwat badlein|Please help me change position.|میری کروٹ بدلنے میں مدد کریں۔|Meri karwat badalne mein madad karein.|comfort',
'Food|کھانا|Khana|I am hungry.|مجھے بھوک لگی ہے۔|Mujhe bhook lagi hai.|routine',
'Dry mouth|منہ خشک|Munh khushk|My mouth feels dry.|میرا منہ خشک ہے۔|Mera munh khushk hai.|water',
'Rest|آرام|Aaram|I would like to rest.|مجھے آرام کرنا ہے۔|Mujhe aaram karna hai.|moon',
'Personal care|ذاتی دیکھ بھال|Zaati dekh bhaal|I need help with personal care.|مجھے ذاتی دیکھ بھال میں مدد چاہیے۔|Mujhe zaati dekh bhaal mein madad chahiye.|help');
group('personal','Personal care|ذاتی دیکھ بھال|Zaati dekh bhaal',
'Hungry|بھوک|Bhook|I am hungry.|مجھے بھوک لگی ہے۔|Mujhe bhook lagi hai.|routine',
'Dry mouth|منہ خشک ہے|Munh khushk hai|My mouth feels dry.|میرا منہ خشک ہے۔|Mera munh khushk hai.|water',
'Glasses|عینک|Ainak|Please bring my glasses.|میری عینک لے آئیں۔|Meri ainak le aayen.|eye',
'Phone|فون|Phone|Please bring my phone.|میرا فون لے آئیں۔|Mera phone le aayen.|phone');
group('body','Where it hurts|درد کی جگہ|Dard ki jagah',
'Head|سر|Sar|My head hurts.|میرے سر میں درد ہے۔|Mere sar mein dard hai.|person',
'Back|کمر|Kamar|My back hurts.|میری کمر میں درد ہے۔|Meri kamar mein dard hai.|comfort',
'Stomach|پیٹ|Pait|My stomach hurts.|میرے پیٹ میں درد ہے۔|Mere pait mein dard hai.|person',
'Chest|سینہ|Seena|My chest hurts.|میرے سینے میں درد ہے۔|Mere seenay mein dard hai.|heart',
'Neck|گردن|Gardan|My neck hurts.|میری گردن میں درد ہے۔|Meri gardan mein dard hai.|person',
'Arms|بازو|Bazoo|My arm hurts.|میرے بازو میں درد ہے۔|Mere bazoo mein dard hai.|person',
'Legs|ٹانگیں|Taangein|My leg hurts.|میری ٹانگ میں درد ہے۔|Meri taang mein dard hai.|person',
'Other area|دوسری جگہ|Doosri jagah|I have pain in another area.|مجھے دوسری جگہ درد ہے۔|Mujhe doosri jagah dard hai.|heart');
group('medical','Medical requests|طبی مدد|Tibbi madad',
'Call nurse|نرس کو بلائیں|Nurse ko bulayein|Please call the nurse.|براہ کرم نرس کو بلائیں۔|Nurse ko bulayein.|person',
'Call doctor|ڈاکٹر کو بلائیں|Doctor ko bulayein|Please call the doctor.|براہ کرم ڈاکٹر کو بلائیں۔|Doctor ko bulayein.|person',
'Breathing difficulty|سانس میں دشواری|Saans mein dushwari|I am having difficulty breathing.|مجھے سانس لینے میں دشواری ہے۔|Mujhe saans lene mein dushwari hai.|heart',
'Medication question|دوا کا سوال|Dawa ka sawal|I have a question about my medication.|میرا دوا کے بارے میں سوال ہے۔|Mera dawa ke bare mein sawal hai.|questions',
'Nausea|متلی|Matli|I feel nauseous.|مجھے متلی ہو رہی ہے۔|Mujhe matli ho rahi hai.|heart',
'Dizziness|چکر|Chakkar|I feel dizzy.|مجھے چکر آ رہے ہیں۔|Mujhe chakkar aa rahe hain.|person',
'Immediate help|فوری مدد|Fori madad|I need immediate help.|مجھے فوری مدد چاہیے۔|Mujhe fori madad chahiye.|help',
'Medication concern|دوا میں مسئلہ|Dawa mein masla|I am concerned about my medication.|مجھے اپنی دوا کے بارے میں تشویش ہے۔|Mujhe apni dawa ke bare mein tashweesh hai.|questions');
group('family','Family|گھر والے|Ghar walay',
'Contact|رابطہ|Rabta|Please contact my family.|براہ کرم میرے گھر والوں سے رابطہ کریں۔|Barah-e-karam mere ghar walon se rabta karein.|phone',
'Talk to family|گھر والوں سے بات|Ghar walon se baat|I would like to speak with my family.|مجھے اپنے گھر والوں سے بات کرنی ہے۔|Mujhe apne ghar walon se baat karni hai.|family',
'Visit|ملاقات|Mulaqat|Can my family visit me?|کیا میرے گھر والے مجھ سے مل سکتے ہیں؟|Kya mere ghar walay mujh se mil saktay hain?|home',
'Someone else|کوئی اور|Koi aur|I mean someone else.|میرا مطلب کسی اور سے ہے۔|Mera matlab kisi aur se hai.|people');
group('comfort','Comfort|آرام|Aaram',
'Stay with me|ساتھ رہیں|Saath rahein|Please stay with me.|براہ کرم میرے ساتھ رہیں۔|Barah-e-karam mere saath rahein.|family',
'Pillow|تکیہ|Takiya|Please adjust my pillow.|میرا تکیہ ٹھیک کر دیں۔|Mera takiya theek kar dein.|comfort',
'Blanket|کمبل|Kambal|Please bring me a blanket.|مجھے ایک کمبل لا دیں۔|Mujhe aik kambal la dein.|blanket',
'Rest|آرام|Aaram|I would like to rest.|مجھے آرام کرنا ہے۔|Mujhe aaram karna hai.|moon');
group('help','Help|مدد|Madad',
'Device help|آلے میں مدد|Aalay mein madad|I need help using this device.|مجھے یہ آلہ استعمال کرنے میں مدد چاہیے۔|Mujhe yeh aala istemal karne mein madad chahiye.|help',
'Repeat|دہرائیں|Dohrayein|Please repeat that.|براہ کرم دوبارہ کہیں۔|Barah-e-karam dobara kahein.|repeat',
'Slower|آہستہ|Aahista|Please speak slowly.|آہستہ بات کریں۔|Aahista baat karein.|speak',
'Wait|انتظار|Intezaar|Please wait.|براہ کرم انتظار کریں۔|Barah-e-karam intezaar karein.|pause');
group('talk','Talk to caregiver|دیکھ بھال کرنے والے سے بات|Dekh bhaal karne walay se baat',
'Caregiver|دیکھ بھال کرنے والا|Dekh bhaal karne wala|I want to speak to my caregiver.|مجھے اپنی دیکھ بھال کرنے والے سے بات کرنی ہے۔|Mujhe apni dekh bhaal karne walay se baat karni hai.|person',
'Let me speak|میری بات سنیں|Meri baat sunein|I would like to communicate.|مجھے بات کرنی ہے۔|Mujhe baat karni hai.|talk',
'I did not understand|سمجھ نہیں آئی|Samajh nahi aayi|I did not understand.|مجھے سمجھ نہیں آئی۔|Mujhe samajh nahi aayi.|questions',
'Thank you|شکریہ|Shukriya|Thank you.|شکریہ۔|Shukriya.|heart');
group('people','People|لوگ|Log',
'Mother|امی|Ammi|Please contact my mother.|میری امی سے رابطہ کریں۔|Meri ammi se rabta karein.|person',
'Father|ابو|Abbu|Please contact my father.|میرے ابو سے رابطہ کریں۔|Mere abbu se rabta karein.|person',
'Brother|بھائی|Bhai|Please contact my brother.|میرے بھائی سے رابطہ کریں۔|Mere bhai se rabta karein.|person',
'Sister|بہن|Behen|Please contact my sister.|میری بہن سے رابطہ کریں۔|Meri behen se rabta karein.|person');
group('room','Room|کمرہ|Kamra',
'Lighting|روشنی|Roshni|Please adjust the room lighting.|کمرے کی روشنی ٹھیک کر دیں۔|Kamray ki roshni theek kar dein.|room',
'Too hot|گرمی|Garmi|I feel too hot.|مجھے بہت گرمی لگ رہی ہے۔|Mujhe bohat garmi lag rahi hai.|sun',
'Too cold|سردی|Sardi|I feel too cold.|مجھے بہت سردی لگ رہی ہے۔|Mujhe bohat sardi lag rahi hai.|cold',
'Quiet|خاموشی|Khamoshi|Please reduce the noise.|شور کم کر دیں۔|Shor kam kar dein.|quiet');
group('feelings','Feelings|احساسات|Ehsaasaat',
'Happy|خوش|Khush|I feel happy.|میں خوش ہوں۔|Main khush hoon.|feelings',
'Worried|پریشان|Pareshan|I feel worried.|میں پریشان ہوں۔|Main pareshan hoon.|worried',
'Sad|اداس|Udaas|I feel sad.|میں اداس ہوں۔|Main udaas hoon.|sad',
'Tired|تھکن|Thakan|I feel tired.|مجھے تھکن محسوس ہو رہی ہے۔|Mujhe thakan mehsoos ho rahi hai.|moon');
group('replies','Quick replies|فوری جواب|Fori jawab',
'Yes|ہاں|Haan|Yes.|ہاں۔|Haan.|yes',
'No|نہیں|Nahi|No.|نہیں۔|Nahi.|no',
'That is right|درست ہے|Durust hai|That is what I meant.|میرا یہی مطلب تھا۔|Mera yehi matlab tha.|confirm',
'Not what I meant|میرا یہ مطلب نہیں تھا|Mera yeh matlab nahi tha|That is not what I meant.|میرا یہ مطلب نہیں تھا۔|Mera yeh matlab nahi tha.|cancel');
group('activities','Activities|سرگرمیاں|Sargarmiyan',
'Music|موسیقی|Moseeqi|Please play some music.|کچھ موسیقی سنا دیں۔|Kuch moseeqi suna dein.|music',
'Read|پڑھنا|Parhna|Please read to me.|مجھے کچھ پڑھ کر سنائیں۔|Mujhe kuch parh kar sunayein.|study',
'My phone|میرا فون|Mera phone|Please bring my phone.|میرا فون لا دیں۔|Mera phone la dein.|phone',
'Video|ویڈیو|Video|I would like to watch a video.|مجھے ویڈیو دیکھنی ہے۔|Mujhe video dekhni hai.|activities');
group('study','Learning|پڑھائی|Parhai',
'Explain|سمجھائیں|Samjhayein|Please explain this again.|یہ دوبارہ سمجھا دیں۔|Yeh dobara samjha dein.|questions',
'My turn|میری باری|Meri baari|I have an answer.|میرے پاس جواب ہے۔|Mere paas jawab hai.|talk',
'More time|مزید وقت|Mazeed waqt|I need more time.|مجھے مزید وقت چاہیے۔|Mujhe mazeed waqt chahiye.|routine',
'Write it down|لکھ دیں|Likh dein|Please write that down.|یہ لکھ دیں۔|Yeh likh dein.|edit');
group('routine','Daily routine|روزمرہ|Rozmarra',
'Wash|منہ دھونا|Munh dhona|I would like to wash my face.|مجھے منہ دھونا ہے۔|Mujhe munh dhona hai.|water',
'Bathroom|غسل خانہ|Ghusl khana|I need the bathroom.|مجھے غسل خانے جانا ہے۔|Mujhe ghusl khanay jana hai.|door',
'Clothes|کپڑے|Kapray|I would like to change clothes.|مجھے کپڑے بدلنے ہیں۔|Mujhe kapray badalnay hain.|blanket',
'Sleep|نیند|Neend|I would like to sleep.|مجھے سونا ہے۔|Mujhe sona hai.|moon');
group('questions','Questions|سوالات|Sawalat',
'Time|وقت|Waqt|What time is it?|کیا وقت ہوا ہے؟|Kya waqt hua hai?|routine',
'Where|کہاں|Kahaan|Where am I?|میں کہاں ہوں؟|Main kahaan hoon?|home',
'Who|کون|Kaun|Who is here?|یہاں کون ہے؟|Yahaan kaun hai?|people',
'Next|آگے|Aagay|What happens next?|اب کیا ہو گا؟|Ab kya ho ga?|questions');
group('preferences','Preferences|پسند|Pasand',
'Privacy|تنہائی|Tanhai|I would like some privacy.|مجھے کچھ دیر تنہائی چاہیے۔|Mujhe kuch dair tanhai chahiye.|door',
'Show me|دکھائیں|Dikhayein|Please show me the options.|مجھے دستیاب انتخاب دکھائیں۔|Mujhe dastiyaab intikhab dikhayein.|eye',
'Later|بعد میں|Baad mein|Let us talk later.|بعد میں بات کرتے ہیں۔|Baad mein baat kartay hain.|routine',
'Stop|رک جائیں|Ruk jayein|Please stop.|براہ کرم رک جائیں۔|Barah-e-karam ruk jayein.|pause');
// Original 48-unit line drawings. The surrounding card supplies the accessible name.
const line = {
family:'M4 38v-5a9 9 0 0 1 14-7M44 38v-5a9 9 0 0 0-14-7M16 41v-3a8 8 0 0 1 16 0v3M19 15a6 6 0 1 1-12 0 6 6 0 1 1 12 0M41 15a6 6 0 1 1-12 0 6 6 0 1 1 12 0M29 24a5 5 0 1 1-10 0 5 5 0 1 1 10 0',
comfort:'M8 10Q0 5 6 17V31Q0 43 10 38Q24 42 38 38Q48 43 42 31V17Q48 5 38 10Q24 6 8 10ZM12 17l3 3M36 31l-3-3M36 17l-3 3M12 31l3-3',
help:'M13 26V12a3 3 0 0 1 6 0v10V7a3 3 0 0 1 6 0v15V10a3 3 0 0 1 6 0v13-7a3 3 0 0 1 6 0v13a13 13 0 0 1-23 9L5 26q-2-6 4-4zM20 30q5-5 9 0',
talk:'M4 21Q4 6 24 6T44 21Q44 36 24 36H19L8 42L10 32Q4 28 4 21ZM15 21h1M23 21h1M31 21h1',
phone:'M9 6h7l4 10-5 5q4 8 12 12l5-5 10 4v7q-1 5-8 3Q13 36 6 14Q4 7 9 6Z',
home:'M4 22L24 5l20 17M9 19v22h11V28h8v13h11V19',
person:'M32 14a8 8 0 1 1-16 0 8 8 0 1 1 16 0M9 41a15 14 0 0 1 30 0Z',
moon:'M39 32A18 18 0 1 1 17 7Q14 31 39 32ZM33 6v12M27 12h12',
blanket:'M7 10Q7 6 12 6H39V42H12Q7 42 7 38ZM7 15H39M27 15v27M7 33h32',
repeat:'M7 23Q7 13 17 13H40l-7-7M40 13l-7 7M41 25Q41 35 31 35H8l7 7M8 35l7-7',
speak:'M6 17h8L25 7v34L14 31H6ZM31 17q6 7 0 14M37 11q11 13 0 26',
quiet:'M6 17h8L25 7v34L14 31H6ZM32 19l10 10M42 19L32 29',
pause:'M13 9h7v30h-7ZM28 9h7v30h-7Z',
questions:'M42 24a18 18 0 1 1-36 0 18 18 0 1 1 36 0M18 19a6 6 0 1 1 9 5q-3 1-3 4M24 34h.2',
heart:'M24 41L7 24C-4 9 15 1 24 14C33 1 52 9 41 24Z',
room:'M18 32q0-3-4-7a13 13 0 1 1 20 0q-4 4-4 7zM19 37h10M22 42h4',
sun:'M34 24a10 10 0 1 1-20 0 10 10 0 1 1 20 0M24 4v5M24 39v5M4 24h5M39 24h5M10 10l3 3M35 35l3 3M10 38l3-3M35 13l3-3',
cold:'M24 5v38M8 14l32 20M8 34l32-20M19 8l5 5 5-5M19 40l5-5 5 5M8 20l7-2-1-7M8 28l7 2-1 7M40 20l-7-2 1-7M40 28l-7 2 1 7',
yes:'M7 24l11 11 23-23',no:'M10 10l28 28M10 38l28-28',
music:'M19 34V12l20-5v22M19 34a6 5 0 1 1-12 0 6 5 0 1 1 12 0M39 29a6 5 0 1 1-12 0 6 5 0 1 1 12 0',
study:'M24 12Q14 5 5 9V37Q14 33 24 40Q34 33 43 37V9Q34 5 24 12V40',
activities:'M6 10h36v28H6ZM19 17l12 7-12 7Z',
routine:'M42 24a18 18 0 1 1-36 0 18 18 0 1 1 36 0M24 12v12l8 5',
edit:'M7 41l3-11L34 6l8 8-24 24-11 3ZM28 12l8 8M10 30l8 8',
water:'M24 5Q10 21 10 29a14 14 0 0 0 28 0Q38 21 24 5ZM17 29q0 5 5 7',
door:'M5 42h38M10 42V6h28v36M29 25h2',
eye:'M3 24Q24-6 45 24Q24 54 3 24ZM31 24a7 7 0 1 1-14 0 7 7 0 1 1 14 0',
send:'M5 21L42 6 28 43l-6-16zM22 27L42 6',
keyboard:'M4 11h40v26H4ZM11 18h1m7 0h1m7 0h1m7 0h1M11 24h1m7 0h1m7 0h1m7 0h1M16 30h16',
star:'M24 4l6 13 14 2-10 10 2 14-12-7-12 7 2-14-10-10 14-2z',
more:'M10 24h1M23 24h1M36 24h1',
back:'M7 24h34M21 10L7 24l14 14',
settings:'M6 14h9m8 0h19M6 34h20m8 0h8M23 14a4 4 0 1 1-8 0 4 4 0 1 1 8 0M34 34a4 4 0 1 1-8 0 4 4 0 1 1 8 0',
scan:'M6 17V6h11M31 6h11v11M42 31v11H31M17 42H6V31M5 24h38',
undo:'M6 18h22q13 0 13 12T28 42M17 7L6 18l11 11',
redo:'M42 18H20Q7 18 7 30T20 42M31 7l11 11-11 11',
delete:'M6 12h36M12 12l2 30h20l2-30M18 12V6h12v6M20 20v14M28 20v14'
};
const face='M42 24a18 18 0 1 1-36 0 18 18 0 1 1 36 0M17 19h1M30 19h1';
Object.assign(line,{people:line.family,feelings:face+'M17 29q7 8 14 0',sad:face+'M17 33q7-8 14 0',worried:face+'M17 31l14-2',message:line.talk,replies:line.talk,preferences:line.settings,confirm:line.yes,cancel:line.no});
function icon(name){
  const d=Object.hasOwn(line,name)?line[name]:line.talk;
  return '<svg viewBox="0 0 48 48" width="48" height="48" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="'+d+'"/></svg>';
}
const controls=[
  ['Talk to nurse','نرس سے بات','Nurse se baat'],
  ['Type','لکھیں','Likhein'],
  ['Edit','تبدیل کریں','Badlein'],
  ['Add more','مزید شامل کریں','Aur'],
  ['Speak only','صرف بولیں','Sirf bolein'],
  ['Confirm & send','تصدیق اور ارسال','Tasdeeq aur bhejein'],
  ['More','مزید','Mazeed'],
  ['Back','واپس','Wapas'],
  ['Home','گھر','Ghar'],
  ['Save','محفوظ','Mehfooz'],
  ['Cancel','منسوخ','Mansookh'],
  ['Meaning is correct','مطلب درست ہے','Matlab durust hai']
];
window.Board={groups,labels,icon,controls};
})();
