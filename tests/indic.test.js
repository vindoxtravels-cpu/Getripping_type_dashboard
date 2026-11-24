/* Indian scripts to English letters. Run: node tests/indic.test.js */
const { romanise } = require("../indic.js");
let fail = 0;
const t = (input, want) => {
  const got = romanise(input);
  const ok = got === want;
  console.log(
    (ok ? "ok   " : "FAIL ") +
      input +
      " -> " +
      got +
      (ok ? "" : "   (wanted " + want + ")"),
  );
  if (!ok) fail++;
};
t("नमस्ते", "namaste");
t("मैं आज बहुत खुश हूँ", "main aaj bahut khush hoon");
t("आप कैसे हैं", "aap kaise hain");
t("समझना", "samajhna");
t("क्या कर रहे हो", "kya kar rahe ho");
t("मेरा नाम राहुल है।", "mera naam raahul hai.");
t("यह वीडियो बहुत अच्छा है", "yah veediyo bahut achchha hai");
t("ನಮಸ್ಕಾರ", "namaskaara");
t("ಕನ್ನಡ", "kannada");
t("నమస్కారం", "namaskaaram");
t("తెలుగు", "telugu");
t("வணக்கம்", "vanakkam");
t("தமிழ்", "thamizh");
t("മലയാളം", "malayaalam");
t("Hello नमस्ते world", "Hello namaste world");
t("", "");
process.exit(fail ? 1 : 0);
