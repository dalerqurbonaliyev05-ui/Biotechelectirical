#include "portal.h"
#include <cstdio>

namespace hisob {

std::string chipId(uint64_t mac) {
  char buf[13];
  // ESP.getEfuseMac() baytlari teskari tartibda: oxirgi bayt eng katta razryadda.
  snprintf(buf, sizeof buf, "%02X%02X%02X%02X%02X%02X", unsigned(mac & 0xFF), unsigned(mac >> 8 & 0xFF),
           unsigned(mac >> 16 & 0xFF), unsigned(mac >> 24 & 0xFF), unsigned(mac >> 32 & 0xFF), unsigned(mac >> 40 & 0xFF));
  return buf;
}

std::string apNomi(uint64_t mac) { return "EnergyVibe-" + chipId(mac).substr(8); }

std::string htmlEsc(const std::string& s) {
  std::string out;
  for (char c : s) {
    switch (c) {
      case '&': out += "&amp;"; break;
      case '<': out += "&lt;"; break;
      case '>': out += "&gt;"; break;
      case '"': out += "&quot;"; break;
      case '\'': out += "&#39;"; break;
      default: out += c;
    }
  }
  return out;
}

std::string jsonEsc(const std::string& s) {
  std::string out;
  for (unsigned char c : s) {
    if (c == '"' || c == '\\') { out += '\\'; out += char(c); }
    else if (c < 0x20) { char b[8]; snprintf(b, sizeof b, "\\u%04x", c); out += b; }
    else out += char(c);
  }
  return out;
}

bool kodYaroqli(const std::string& kod) {
  if (kod.size() != 6) return false;
  for (char c : kod) if (c < '0' || c > '9') return false;
  return true;
}

static const char* USLUB =
    "<meta name=viewport content='width=device-width,initial-scale=1'><style>"
    "*{box-sizing:border-box}body{margin:0;font:16px/1.45 system-ui,sans-serif;color:#1b1d1f;background:#fff}"
    ".bar{background:#ffcc00;padding:12px 16px;font-weight:800;display:flex}.bar small{margin-left:auto;font-weight:600}"
    ".in{padding:16px;max-width:460px;margin:auto}h1{font-size:21px;margin:4px 0 6px}p{margin:0 0 12px;color:#3c4146}"
    "label{display:block;font-weight:700;font-size:14px;margin:14px 0 6px}"
    ".net label{display:flex;justify-content:space-between;font-weight:400;margin:0;padding:11px 12px;border-bottom:1px solid #e3e5e2}"
    ".net{border:1px solid #c9cdc8;border-radius:8px;max-height:260px;overflow:auto}.net input{margin-right:8px}"
    "input[type=password],input[type=text],input[inputmode]{width:100%;font:inherit;padding:12px;border:1px solid #9aa09a;border-radius:8px}"
    ".kod{font:700 26px ui-monospace,monospace;letter-spacing:.35em;text-align:center}"
    ".hint{font-size:13px;color:#5b6168;margin-top:6px}.xato{background:#fde8e6;color:#8a1c12;padding:10px 12px;border-radius:8px}"
    "button{width:100%;margin-top:18px;font:700 17px system-ui;padding:14px;border:0;border-radius:8px;background:#1b1d1f;color:#ffcc00}"
    ".step{display:flex;gap:10px;margin:12px 0}.step b{width:24px;height:24px;border-radius:50%;flex:none;display:grid;place-items:center;font-size:13px;background:#e3e5e2}"
    ".ok b{background:#1f8a4c;color:#fff}.on b{background:#ffcc00}.no b{background:#c0392b;color:#fff}"
    ".card{background:#e9ebe8;border-radius:10px;padding:12px;margin-top:14px}.card div{display:flex;justify-content:space-between}"
    "</style>";

static std::string bosh(const std::string& id) {
  return "<!DOCTYPE html><html lang=uz><head><meta charset=utf-8><title>EnergyVibe hisoblagich</title>" + std::string(USLUB) +
         "</head><body><div class=bar>&#9889; EnergyVibe hisoblagich<small>ID " + htmlEsc(id) + "</small></div><div class=in>";
}

std::string sozlashSahifa(const std::vector<Tarmoq>& tarmoqlar, const std::string& id, const std::string& xato) {
  std::string h = bosh(id);
  h += "<h1>Hisoblagichni ulash</h1><p>Uy Wi-Fi tarmog&#8216;ini tanlang va Telegram botdan olgan 6 xonali kodni yozing.</p>";
  if (!xato.empty()) h += "<p class=xato>" + htmlEsc(xato) + "</p>";
  h += "<form method=post action=/ulash><label>Uy Wi-Fi tarmog&#8216;i</label><div class=net>";
  for (size_t i = 0; i < tarmoqlar.size(); i++) {
    const Tarmoq& t = tarmoqlar[i];
    const char* belgi = t.rssi > -60 ? "&#9602;&#9604;&#9606;&#9608;" : t.rssi > -70 ? "&#9602;&#9604;&#9606;" : t.rssi > -80 ? "&#9602;&#9604;" : "&#9602;";
    h += "<label><span><input type=radio name=ssid value=\"" + htmlEsc(t.nomi) + "\"" + (i == 0 ? " checked" : "") + ">" +
         htmlEsc(t.nomi) + (t.ochiq ? " (parolsiz)" : "") + "</span><span>" + belgi + "</span></label>";
  }
  if (tarmoqlar.empty()) h += "<label>Tarmoq topilmadi. Sahifani yangilang.</label>";
  h += "</div><div class=hint><a href=/yangila>Ro&#8216;yxatni yangilash</a> &middot; Yashirin tarmoq: <input type=text name=yashirin "
       "placeholder='nomini yozing' style='width:auto;padding:4px 6px'></div>"
       "<label>Wi-Fi paroli</label><input type=password name=parol autocomplete=off>"
       "<label>Bog&#8216;lash kodi (botdan)</label><input class=kod name=kod inputmode=numeric pattern='[0-9]{6}' maxlength=6 required>"
       "<div class=hint>@hisoblagichapi_bot &rarr; /hisoblagich. Kod 15 daqiqa amal qiladi.</div>"
       "<button>Ulash</button></form></div></body></html>";
  return h;
}

std::string holatSahifa(const std::string& id) {
  std::string h = bosh(id);
  h += "<h1 id=t>Ulanmoqda&hellip;</h1><p id=p>Sahifani yopmang, 30 soniyagacha davom etadi.</p><div id=q></div>"
       "<div class=card id=o style=display:none><b>PZEM o&#8216;lchovi (hozir)</b><div><span>Kuchlanish</span><span id=v></span></div>"
       "<div><span>Tok</span><span id=a></span></div><div><span>Quvvat</span><span id=w></span></div></div>"
       "<p id=x></p></div><script>"
       "var N=['Uy Wi-Fi tarmog\\u2018iga ulanish','Internet va vaqt','Kod serverda tekshirilmoqda','Kalit saqlanadi'];"
       "function f(){fetch('/holat').then(function(r){return r.json()}).then(function(s){"
       "var q='';for(var i=0;i<4;i++){var c=i<s.qadam?'ok':i==s.qadam?(s.xato?'no':'on'):'';"
       "q+='<div class=\"step '+c+'\"><b>'+(c=='ok'?'&#10003;':c=='no'?'!':i+1)+'</b><div>'+N[i]+'</div></div>'}"
       "document.getElementById('q').innerHTML=q;"
       "if(s.v){document.getElementById('o').style.display='';v.textContent=s.v+' V';a.textContent=s.a+' A';w.textContent=s.w+' Vt'}"
       "if(s.xato){t.textContent='Ulanmadi';p.textContent=s.xato;x.innerHTML='<a href=/>Qaytadan kiritish</a>';return}"
       "if(s.tayyor){t.textContent='\\u2705 Hisoblagich ulandi';p.textContent='Telegram botga xabar keldi. Telefoningizni odatdagi Wi-Fi\\'ga "
       "qaytaring: bu tarmoq 1 daqiqada o\\u2018chadi.';return}setTimeout(f,1500)}).catch(function(){setTimeout(f,2000)})}f()"
       "</script></body></html>";
  return h;
}

std::string ulashJson(const std::string& kod, const std::string& chip, const std::vector<HisoblagichTavsif>& h) {
  std::string out = "{\"kod\":\"" + jsonEsc(kod) + "\",\"qurilma\":\"" + jsonEsc(chip) + "\",\"kanallar\":[";
  for (size_t i = 0; i < h.size(); i++) {
    if (i) out += ',';
    out += "{\"nomi\":\"" + jsonEsc(h[i].nomi) + "\",\"faza\":" + (h[i].faza == 3 ? "3" : "1") + "}";
  }
  return out + "]}";
}

static bool kalitBelgisi(char c) {
  return (c >= 'a' && c <= 'z') || (c >= 'A' && c <= 'Z') || (c >= '0' && c <= '9') || c == '_' || c == '-';
}

bool kalitlarniOl(const std::string& javob, size_t kutilgan, std::vector<std::string>& kalitlar) {
  kalitlar.clear();
  size_t i = javob.find("\"kalitlar\"");
  if (i == std::string::npos) return false;
  i = javob.find('[', i);
  const size_t end = javob.find(']', i);
  if (i == std::string::npos || end == std::string::npos) return false;
  while (true) {
    const size_t a = javob.find('"', i);
    if (a == std::string::npos || a > end) break;
    const size_t b = javob.find('"', a + 1);
    if (b == std::string::npos || b > end) return false;
    const std::string k = javob.substr(a + 1, b - a - 1);
    if (k.size() < 20 || k.size() > 80 || k.rfind("hm_", 0) != 0) return false;
    for (char c : k) if (!kalitBelgisi(c)) return false;
    kalitlar.push_back(k);
    i = b + 1;
  }
  return kalitlar.size() == kutilgan;
}

std::string xatoMatni(const std::string& javob) {
  size_t i = javob.find("\"error\"");
  if (i == std::string::npos) return "";
  i = javob.find('"', javob.find(':', i));
  if (i == std::string::npos) return "";
  std::string out;
  for (size_t j = i + 1; j < javob.size() && javob[j] != '"'; j++) {
    if (javob[j] == '\\' && j + 1 < javob.size()) j++;
    out += javob[j];
  }
  return out;
}

}  // namespace hisob
