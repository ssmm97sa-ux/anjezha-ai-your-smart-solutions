# Roadmap

- [x] تحديث عرض خدمة السيرة الذاتية إلى 19 AED مع السعر السابق والعرض والمزايا وCTA.
- [x] إبقاء الخدمات الأخرى دون تغيير وربط CV برابط Ziina لفئة 19 AED.
- [x] فحص البناء وتجربة العرض ومسار الدفع.

- [x] إضافة خدمات المبدعين بنطاق كتابي واضح وأسعارها المطلوبة.
- [x] تحديث الصفحة الرئيسية وصفحة المبدعين وبطاقات الخدمات والأسئلة.
- [x] حماية مسار الطلب الحالي وإظهار عدم تفعيل الدفع للفئات التي لا تملك رابطاً.
- [x] اختبار أسعار الخدمات ومسارات الطلب والعرض على الجوال والحاسوب.

## Draft order safety and administration
- [x] Verify fail-closed checkout and unchanged catalogs on desktop/mobile using isolated tests (24 unit tests and all 12 service-card flows at both sizes).
- [ ] Connect durable order saving, server-issued IDs, idempotency and private attachments — blocked: Cloud/storage/schema cannot be added in this draft.
- [ ] Connect admin authentication, user profiles (confirmed required), separate roles, order/customer management, search, filters and CSV — blocked: no account system or data storage; cannot add them in this draft.
- [ ] Connect verified payment status and revenue statistics — blocked: no verified Ziina callback/reconciliation integration.
- [x] Save draft-only safety changes without publishing or writing live data.
