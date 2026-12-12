#include "paket.h"
#include <cstdio>

namespace hisob {

// Howard Hinnant'ning civil_from_days algoritmi.
static void civil(int64_t days, int& y, unsigned& m, unsigned& d) {
  days += 719468;
  const int64_t era = (days >= 0 ? days : days - 146096) / 146097;
  const unsigned doe = unsigned(days - era * 146097);
  const unsigned yoe = (doe - doe / 1460 + doe / 36524 - doe / 146096) / 365;
  const unsigned doy = doe - (365 * yoe + yoe / 4 - yoe / 100);
  const unsigned mp = (5 * doy + 2) / 153;
  d = doy - (153 * mp + 2) / 5 + 1;
  m = mp < 10 ? mp + 3 : mp - 9;
  y = int(yoe + era * 400 + (m <= 2));
}

std::string isoUtc(int64_t t) {
  int64_t days = t >= 0 ? t / 86400 : (t - 86399) / 86400;
  int64_t sec = t - days * 86400;
  int y; unsigned m, d;
  civil(days, y, m, d);
  char buf[32];
  snprintf(buf, sizeof buf, "%04d-%02u-%02uT%02d:%02d:%02dZ", y, m, d, int(sec / 3600), int(sec / 60 % 60), int(sec % 60));
  return buf;
}

// pf (quvvat koeffitsienti) qurilmani tanishga yordam beradi: qizdirgich ≈ 1, dvigatel ≈ 0.7–0.85.
std::string oqishJson(const Oqish& x, const char* deviceId) {
  char buf[200];
  const int n = snprintf(buf, sizeof buf, "{\"ts\":\"%s\",\"p_w\":%.1f,\"v_v\":%.1f,\"i_a\":%.3f,\"f_hz\":%.1f,\"pf\":%.2f",
                         isoUtc(x.unixS).c_str(), x.o.powerW, x.o.voltV, x.o.currentA, x.o.freqHz, x.o.pf);
  std::string out(buf, n > 0 ? size_t(n) : 0);
  if (deviceId && *deviceId) {
    out += ",\"deviceId\":\"";
    out += deviceId;  // faqat sozlamadagi qisqa nom (L1, L2 ...): qochirish shart emas
    out += '"';
  }
  out += '}';
  return out;
}

}  // namespace hisob
