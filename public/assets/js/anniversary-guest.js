const translations = {
  'zh-CN': {root:'/',brand:'种生基 · 十周年',title:'种生基线上说明会',video:'简体中文版',videoId:'FPEynhlNfkA',open:'无法播放？在 YouTube 观看',
    join:'我想参与',refund:'我不参与，申请退回 US$15',
    hint:'点击申请后，请填写并发送邮件。梁先生会人工核对订单，将 US$15 预约金原路退回。若未打开邮件应用，请直接联系下方邮箱。',
    subject:'十周年说明会 · US$15 预约金退款申请',body:'梁先生您好，我决定不参与此次活动，申请将 US$15 预约金全额原路退回。\n付款邮箱：\n付款日期：\nStripe 收据编号（如有）：',
    thanks:'非常感谢您的参与！',welcome:'恭喜您参加种生基引入中国大陆10周年特惠活动！',save:'请保存好梁东荣的联系方式。',email:'邮箱',phone:'手机',wechat:'微信 WeChat',home:'返回官网'},
  'zh-TW': {root:'/zh-tw/',brand:'種生基 · 十週年',title:'種生基線上說明會',video:'繁體中文版',videoId:'ogPnQglfBao',open:'無法播放？前往 YouTube 觀看',
    join:'我想參與',refund:'我不參與，申請退回 US$15',
    hint:'點擊申請後，請填妥並寄出郵件。梁先生會人工核對訂單，將 US$15 預約金退回原付款方式。若未開啟郵件程式，請直接聯絡下方信箱。',
    subject:'十週年說明會 · US$15 預約金退款申請',body:'梁先生您好，我決定不參與此次活動，申請將 US$15 預約金全額退回原付款方式。\n付款信箱：\n付款日期：\nStripe 收據編號（如有）：',
    thanks:'非常感謝您的參與！',welcome:'恭喜您參加種生基引入中國大陸10週年特惠活動！',save:'請保存好梁東榮的聯絡方式。',email:'電子信箱',phone:'手機',wechat:'微信 WeChat',home:'返回官網'},
  en: {root:'/en/',brand:'Sheng Ji · 10 years',title:'Sheng Ji Online Briefing',video:'English recording',videoId:'zqnXZnqWiHc',open:'Having trouble playing the video? Watch on YouTube',
    join:'I want to join',refund:'Decline and request a US$15 refund',
    hint:'Complete and send the email to request a refund. Mr. Liang will verify your booking manually and refund the US$15 deposit to your original payment method. If your email app does not open, write to the address below.',
    subject:'Anniversary briefing · US$15 deposit refund request',body:'Dear Mr. Liang, I have decided not to participate. Please refund my US$15 deposit to the original payment method.\nPayment email:\nPayment date:\nStripe receipt number (if available):',
    thanks:'Thank you for joining us!',welcome:'Welcome to our special event marking 10 years since Sheng Ji came to mainland China.',save:'Please save Liang Dongrong’s contact details.',email:'Email',phone:'Phone',wechat:'WeChat',home:'Return to the website'}
};
function render(lang) {
  const t=translations[lang];
  document.documentElement.lang=lang;
  document.title=document.querySelector('#join') ? t.title : t.thanks;
  document.querySelectorAll('[data-copy]').forEach(el=>el.textContent=t[el.dataset.copy]);
  document.querySelectorAll('[data-home]').forEach(el=>el.href=t.root);
  document.querySelectorAll('[data-lang]').forEach(el=>el.setAttribute('aria-pressed',String(el.dataset.lang===lang)));
  const refund=document.querySelector('#refund');
  if(refund){
    refund.href='mailto:liangdongrong@gmail.com?subject='+encodeURIComponent(t.subject)+'&body='+encodeURIComponent(t.body.replaceAll('\n','\r\n'));
  }
  const player=document.querySelector('iframe');
  if(player){
    const url='https://www.youtube.com/embed/'+t.videoId+'?playsinline=1&rel=0';
    if(player.src!==url) player.src=url;
    player.title=t.title+' · '+t.video;
    document.querySelector('[data-copy="open"]').href='https://youtu.be/'+t.videoId;
  }
  try {localStorage.setItem('anniversary-language',lang)} catch {}
}
let saved;
try {saved=localStorage.getItem('anniversary-language')} catch {}
render(Object.hasOwn(translations,saved)?saved:/^zh-(TW|HK|MO|Hant)/i.test(navigator.language)?'zh-TW':/^zh/i.test(navigator.language)?'zh-CN':'en');
document.querySelectorAll('[data-lang]').forEach(el=>el.addEventListener('click',()=>render(el.dataset.lang)));
