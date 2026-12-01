// Rou Wellness 預約寄信：讓預約系統用這個 Gmail 寄確認信和通知。
var SENDER_NAME = 'Rou Wellness 柔柔老師';

function doPost(e) {
  var props = PropertiesService.getScriptProperties();
  var secret = props.getProperty('SECRET');
  var d;
  try { d = JSON.parse(e.postData.contents); } catch (err) { return out({ ok: false }); }
  if (!secret || d.secret !== secret) return out({ ok: false });
  if (d.calendar) return out(syncCalendar(d.calendar, props));
  var teacher = props.getProperty('TEACHER_EMAIL') || Session.getEffectiveUser().getEmail();
  if (d.to && d.subject && d.body) {
    MailApp.sendEmail(d.to, d.subject, d.body, { name: SENDER_NAME, replyTo: teacher });
  }
  if (d.teacherSubject && teacher) {
    MailApp.sendEmail(teacher, d.teacherSubject, d.teacherBody || d.body || '', { name: 'Rou Wellness 預約系統', replyTo: d.to || teacher });
  }
  return out({ ok: true });
}

function out(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

// 預約寫進日曆：預設是這個 Gmail 的主要日曆。
// 想改用另一個日曆，在「專案設定 → 指令碼屬性」新增 CALENDAR_ID（日曆設定裡的「日曆 ID」）。
function syncCalendar(c, props) {
  var id = props.getProperty('CALENDAR_ID');
  var cal = id ? CalendarApp.getCalendarById(id) : CalendarApp.getDefaultCalendar();
  if (!cal || !c.id || !c.start || !c.end) return { ok: false };
  var start = new Date(c.start), end = new Date(c.end);
  // 同一筆預約的活動用標籤找，先刪掉舊的，避免重複
  var from = new Date(start.getTime() - 86400000), to = new Date(end.getTime() + 86400000);
  cal.getEvents(from, to).forEach(function (ev) { if (ev.getTag('rouBooking') === String(c.id)) ev.deleteEvent(); });
  if (c.action === 'create') {
    var ev = cal.createEvent(c.title || '預約', start, end, { description: c.description || '', location: c.location || '' });
    ev.setTag('rouBooking', String(c.id));
    ev.removeAllReminders();
    ev.addPopupReminder(60);
  }
  return { ok: true };
}

// 第一次手動執行這個函式，讓 Google 詢問寄信和日曆的權限。
function authorize() {
  Logger.log('今天還可以寄 ' + MailApp.getRemainingDailyQuota() + ' 封信');
  Logger.log('日曆：' + CalendarApp.getDefaultCalendar().getName());
}
