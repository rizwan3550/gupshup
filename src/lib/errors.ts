// A trimmed port of dhab-pari's src/lib/errors.ts -- turns a raw
// Postgres/Supabase error into something a reader can act on. GupShup's own
// RPCs (chat_*, calls, e2ee, groups) raise hand-written English messages,
// which get localized via RPC_ERROR_UR below; anything not in that table
// falls through untranslated (better than nothing) rather than being
// swallowed into a generic fallback.
//
// Reads the current language straight off document.documentElement.lang
// (set synchronously by LanguageContext whenever it changes) instead of
// taking a `t`/`lang` argument -- friendlyError() is called from ~15 files
// as a plain function, often outside any component that already has
// useLanguage() in scope, so threading a param through every call site
// would mean touching all of them for no real benefit.

interface PgLikeError {
  message?: string
  code?: string
}

function currentLang(): 'en' | 'ur' {
  if (typeof document === 'undefined') return 'en'
  return document.documentElement.lang === 'ur' ? 'ur' : 'en'
}

const PERMISSION_MESSAGE = {
  en: "You don't have permission to do this. Ask an admin if you need access.",
  ur: 'آپ کو یہ کرنے کی اجازت نہیں ہے۔ رسائی کے لیے ایڈمن سے رابطہ کریں۔',
}
const SESSION_EXPIRED = {
  en: 'Your session has expired. Please log in again.',
  ur: 'آپ کا سیشن ختم ہو گیا ہے۔ براہ کرم دوبارہ لاگ ان کریں۔',
}
const DUPLICATE = {
  en: 'This already exists — it looks like a duplicate.',
  ur: 'یہ پہلے سے موجود ہے — یہ ایک ڈپلیکیٹ لگتا ہے۔',
}
const NETWORK_ERROR = {
  en: 'Could not reach the server. Check your internet connection and try again.',
  ur: 'سرور تک رسائی نہیں ہو سکی۔ اپنا انٹرنیٹ کنکشن چیک کر کے دوبارہ کوشش کریں۔',
}
const DEFAULT_FALLBACK = {
  en: 'Something went wrong. Please try again.',
  ur: 'کچھ غلط ہو گیا۔ براہ کرم دوبارہ کوشش کریں۔',
}

// Raw, hand-written RAISE EXCEPTION text from GupShup's own RPCs
// (supabase/migrations 1047-1078 in dhab-pari), keyed verbatim (lowercased)
// by the English message Postgres sends back. Only messages reachable
// through GupShup's actual RPC surface are listed -- onboarding/invite/
// meeting errors from unrelated features are deliberately left out.
const RPC_ERROR_UR: Record<string, string> = {
  'admin account not found': 'ایڈمن اکاؤنٹ نہیں ملا',
  'admin login required to post in the committee chat': 'کمیٹی چیٹ میں پیغام بھیجنے کے لیے ایڈمن لاگ ان درکار ہے',
  'at least one wrapped recipient key is required': 'کم از کم ایک ریسیور کی ضرورت ہے',
  'attachment path must belong to this group': 'اٹیچمنٹ کا راستہ اس گروپ سے تعلق رکھنا چاہیے',
  'attachment required': 'اٹیچمنٹ درکار ہے',
  'call not found': 'کال نہیں ملی',
  'calls are only supported in a direct message chat': 'کالز صرف براہ راست پیغام چیٹ میں دستیاب ہیں',
  'cannot edit a deleted message': 'حذف شدہ پیغام میں ترمیم نہیں کی جا سکتی',
  'cannot message yourself': 'آپ خود کو پیغام نہیں بھیج سکتے',
  'caption too long': 'کیپشن بہت طویل ہے',
  'chat group not found': 'چیٹ گروپ نہیں ملا',
  'committee access required to post in the committee chat': 'کمیٹی چیٹ میں پیغام بھیجنے کے لیے کمیٹی رسائی درکار ہے',
  'committee access required': 'کمیٹی تک رسائی درکار ہے',
  'committee member not found': 'کمیٹی کا رکن نہیں ملا',
  'description must be 500 characters or fewer': 'تفصیل 500 حروف یا اس سے کم ہونی چاہیے',
  'emoji required': 'ایموجی درکار ہے',
  'encrypted messages are only supported in direct and group chats': 'خفیہ پیغامات صرف براہ راست اور گروپ چیٹس میں دستیاب ہیں',
  'exactly one of portal/admin target must be set': 'بالکل ایک ہدف مقرر ہونا چاہیے',
  'group name must be 1-100 characters': 'گروپ کا نام 1 سے 100 حروف کا ہونا چاہیے',
  'group not found': 'گروپ نہیں ملا',
  'invalid message body': 'پیغام کا متن غلط ہے',
  'login required to create a group': 'گروپ بنانے کے لیے لاگ ان درکار ہے',
  'login required': 'لاگ ان درکار ہے',
  'message body required': 'پیغام کا متن درکار ہے',
  'message must be 1-2000 characters': 'پیغام 1 سے 2000 حروف کا ہونا چاہیے',
  'message not found': 'پیغام نہیں ملا',
  'missing encryption nonce': 'خفیہ کاری کا نانس موجود نہیں',
  'no target specified': 'کوئی ہدف متعین نہیں کیا گیا',
  'not a member of this chat': 'آپ اس چیٹ کے رکن نہیں ہیں',
  'not a member of this group': 'آپ اس گروپ کے رکن نہیں ہیں',
  'not a participant in this conversation': 'آپ اس گفتگو میں شریک نہیں ہیں',
  'not authorized for this tenant': 'اس ادارے کے لیے اجازت نہیں ہے',
  'not authorized to delete this message': 'اس پیغام کو حذف کرنے کی اجازت نہیں ہے',
  'not authorized to edit this message': 'اس پیغام میں ترمیم کرنے کی اجازت نہیں ہے',
  'not authorized to mute': 'میوٹ کرنے کی اجازت نہیں ہے',
  'not authorized to unmute': 'میوٹ ختم کرنے کی اجازت نہیں ہے',
  'not authorized': 'اجازت نہیں ہے',
  'only a group admin can add members': 'صرف گروپ ایڈمن ہی ارکان شامل کر سکتا ہے',
  'only a group admin can change admin status': 'صرف گروپ ایڈمن ہی ایڈمن کا عہدہ تبدیل کر سکتا ہے',
  'only a group admin can change the group description': 'صرف گروپ ایڈمن ہی گروپ کی تفصیل تبدیل کر سکتا ہے',
  'only a group admin can change the group photo': 'صرف گروپ ایڈمن ہی گروپ کی تصویر تبدیل کر سکتا ہے',
  'only a group admin can change who can post': 'صرف گروپ ایڈمن ہی یہ طے کر سکتا ہے کہ کون پیغام بھیج سکتا ہے',
  'only a group admin can delete this group': 'صرف گروپ ایڈمن ہی یہ گروپ حذف کر سکتا ہے',
  'only a group admin can remove members': 'صرف گروپ ایڈمن ہی ارکان کو ہٹا سکتا ہے',
  'only a group admin can rename this group': 'صرف گروپ ایڈمن ہی اس گروپ کا نام تبدیل کر سکتا ہے',
  'only group admins can send messages in this group': 'صرف گروپ ایڈمنز ہی اس گروپ میں پیغام بھیج سکتے ہیں',
  'only text messages can be edited': 'صرف متنی پیغامات میں ترمیم کی جا سکتی ہے',
  'only the callee can accept this call': 'صرف کال موصول کرنے والا ہی اسے قبول کر سکتا ہے',
  'only the callee can decline this call': 'صرف کال موصول کرنے والا ہی اسے مسترد کر سکتا ہے',
  'original message not found in this chat': 'اصل پیغام اس چیٹ میں نہیں ملا',
  'person not found': 'شخص نہیں ملا',
  'portal login required to post in the general chat': 'عمومی چیٹ میں پیغام بھیجنے کے لیے پورٹل لاگ ان درکار ہے',
  'portal login required': 'پورٹل لاگ ان درکار ہے',
  'reactions not supported in this chat': 'اس چیٹ میں ری ایکشنز دستیاب نہیں ہیں',
  'recipient not found': 'وصول کنندہ نہیں ملا',
  'specify exactly one identity to mute': 'میوٹ کرنے کے لیے بالکل ایک شناخت بتائیں',
  'specify exactly one target': 'بالکل ایک ہدف بتائیں',
  'the other person in this chat could not be found': 'اس چیٹ کا دوسرا شخص نہیں مل سکا',
  'this call is no longer ringing': 'یہ کال اب نہیں بج رہی',
  'this message is not encrypted': 'یہ پیغام خفیہ نہیں ہے',
  'this message is too old to edit': 'یہ پیغام ترمیم کرنے کے لیے بہت پرانا ہے',
  'unknown call kind': 'نامعلوم کال کی قسم',
  'unknown group kind': 'نامعلوم گروپ کی قسم',
  'unknown message kind': 'نامعلوم پیغام کی قسم',
  'unknown mute duration': 'میوٹ کا نامعلوم دورانیہ',
  'unknown notification category': 'اطلاع کی نامعلوم قسم',
  'you can no longer call this person': 'اب آپ اس شخص کو کال نہیں کر سکتے',
  'you can no longer message this person': 'اب آپ اس شخص کو پیغام نہیں بھیج سکتے',
  'you have been muted in this chat': 'آپ کو اس چیٹ میں میوٹ کر دیا گیا ہے',
}

function looksMachineGenerated(raw: string): boolean {
  return /^(new row violates|duplicate key|null value|insert or update|update or delete|column .* does not exist|relation .* does not exist)/i.test(raw)
}

export function friendlyError(error: unknown, fallback?: string): string {
  const lang = currentLang()
  const resolvedFallback = fallback ?? DEFAULT_FALLBACK[lang]
  if (!error) return resolvedFallback
  const e = (typeof error === 'object' ? error : {}) as PgLikeError
  const raw = (e.message ?? (typeof error === 'string' ? error : '')).trim()
  const code = e.code ?? ''
  const lower = raw.toLowerCase()

  if (code === '42501' || lower.includes('row-level security') || lower.includes('permission denied')) return PERMISSION_MESSAGE[lang]
  if (code === 'PGRST301' || lower.includes('jwt expired') || lower.includes('invalid token')) return SESSION_EXPIRED[lang]
  if (code === '23505' || lower.includes('duplicate key')) return DUPLICATE[lang]
  if (lower.includes('failed to fetch') || lower.includes('networkerror')) return NETWORK_ERROR[lang]

  if (lang === 'ur' && raw && RPC_ERROR_UR[lower]) return RPC_ERROR_UR[lower]
  if (raw && !looksMachineGenerated(raw)) return raw
  return resolvedFallback
}
