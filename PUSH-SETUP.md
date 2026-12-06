# Push Notification — asol setup (ekbar korlei hobe)

> Age jeta chilo: Admin Panel theke Send korle shudhu `app_broadcasts`
> table e ekta row jomto — keu phone e pathato na. Ar website e
> (Chrome/PWA) push er code-i chilo na, shudhu APK te FCM chilo.
> Tai phone e notification ashto na. Ekhon ja banano hoise:
>
> - **Website / PWA push (VAPID)** — Chrome-Android e site bondho
>   thakleo notification ashe.
> - **Admin add/edit trigger** — Free Class / Teacher / PDF / Exam /
>   Story / Guide add ba edit korlei automatic notification jay.
> - **Manual broadcast** — Admin Panel → Push Notifications → Send.
> - **APK (FCM)** — send-push ekhon FCM-o pathay (section F dekho);
>   APK teo notification ON/OFF My Account card er bell theke.
> - **PWA Install** — homepage er Install Now chaple Chrome er
>   Install prompt khole, Home Screen e add hoy — APK download
>   hoy na. APK file alada link e ache (section G dekho).

## A) Supabase SQL (2 min)

Dashboard → SQL Editor → `supabase/push-setup.sql` er puro content
paste kore Run koro. Eita banabe:

- `push_subscriptions` — phone/browser er push subscription
- `app_broadcasts` — broadcast er record (age theke thakle skip)
- `device_tokens` + `register_device_token()` — APK er FCM token
- `push_log` — ek broadcast ekbar-i jabe (dedupe)

## B) VAPID keys — private key ta shudhu ekhane dibe, kothao commit korbe na

Public key ta age thekei `js/web-push.js` e bosano ache.

Private key (Supabase Edge Function secret e dibe):

```
<tomar VAPID private key — Muse tomake chat e alada kore dibe>
```

> ⚠️ Eita tomar project er private key — kauke dibe na, GitHub e
> tulbe na, screenshot e dekhabe na. Key ta harale ba leak hole
> notun keypair banate hobe (amake bolo, ami baniye dibo).

## C) Edge Function deploy (Dashboard diye, CLI lagbe na)

1. Supabase Dashboard → Edge Functions → **Create a new function**,
   naam: `send-push`
2. `supabase/functions/send-push/index.ts` er puro content (ek file-i,
   ar kichu lagbe na) editor e paste kore **Deploy** chap dao.
   (CLI thakle repo root theke `supabase functions deploy send-push
   --no-verify-jwt` o cholbe.)
3. Function er **Secrets** e ei 3 ta add koro:
   - `PUSH_VAPID_PUBLIC_KEY` =
     `BIdD6_PI0WrS480C3vc-9sD1ZXv8JZxBtQ8TP5jP6X9D7ALIm7B1im0kW81pSp8cUPwOPK5p9Bsn_or1dr-Xvcw`
   - `PUSH_VAPID_PRIVATE_KEY` = `<tomar private key — Muse chat e dibe>`
   - `PUSH_WEBHOOK_SECRET` = nijer banano ekta lomba random string
     (jemon 32 character er — eita B) er key na, alada ekta secret)
4. (Optional, webhook — na korleo cholbe, Admin Panel nijei call kore)
   Dashboard → Database → Webhooks → **Create a new webhook** →
   Table: `app_broadcasts`, Events: `INSERT` →
   URL: `https://egldvxcwtdpqbjreojsq.supabase.co/functions/v1/send-push`
   → HTTP Headers: `x-push-secret: <tomar PUSH_WEBHOOK_SECRET>`

## D) Test koro

1. Phone e Chrome diye site kholo → **Account page** kholo → **My Account
   card er upore dan kunay bell** chap dao → browser permission **Allow**
   dao (bell lal hobe, niche "Notification ON ache" lekhabe).
   APK teo ek-i bell — Account page > My Account card er dan kunay.
2. Admin Panel → Push Notifications → ekta test message Send koro.
3. Phone e notification ashar kotha — site bondho thakleo.
4. Tarpor ekta Free Class / Teacher / PDF add ba edit koro —
   sathe sathe notification jabe (2 minute er moddhe ekoi jinish
   duibar korle 2nd ta jabe na — spam atkate).

## F) APK notification (FCM) — Firebase lagbe

APK te notification pathate Firebase lagbe — code ready, shudhu
Firebase er file/secret 2 ta jaygay dite hobe:

1. **Firebase project banao** (console.firebase.google.com) →
   Android app add koro, package name: `com.changemaker.academy` →
   `google-services.json` download koro. Eita diye notun APK build
   korte hobe (na hole APK te Firebase thakbe na, bell chaple
   "notun APK lagbe" janabe).
2. **Service account**: Firebase Console → Project Settings →
   Service accounts → **Generate new private key** → JSON file
   download koro → oi JSON er puro content (ek line e) Supabase
   Dashboard → Edge Functions → `send-push` → Secrets e
   `FIREBASE_SERVICE_ACCOUNT_JSON` naam e bosao.
3. Tarpor `send-push` function ta abar **Deploy** koro (C step 2
   er moto, notun `index.ts` paste kore).
4. APK install kore Account page er bell ON koro → Admin Panel
   theke Send korle APK teo notification jabe. Admin Panel er
   Push page e Web + APK alada kore dekhabe (koto phone e gelo).

## G) PWA Install — Home Screen e add (APK download chara)

- Homepage er **Install Now** button ekhon APK download kore na.
  Chap dile Chrome er Install prompt khole → Accept korlei app
  Home Screen e icon hisebe add hoy.
- Chrome prompt na dile: Chrome menu (3 dot) → **Add to Home
  screen / Install app**.
- APK file jader dorkar, tara Install button er niche chhoto link
  "APK file download korte chao?" e chap dibe — shudhu tokhon-i
  download hobe.
- PWA install er jonno `manifest.webmanifest` lage — repo te ache,
  icon hisebe age thekei thaka `android-app/assets/icon.png`
  (1024px) use kore, service worker (`sw.js` v31) cache kore.

## E) Jodi notification na ashe

| Symptom | Karon / koronio |
|---|---|
| Bell button-i dekha jay na | Purono tab khula chilo — tab bondho kore notun kore site kholo. Chrome chara onno browser hole Chrome diye try koro. |
| Permission deny hoye gese | Chrome → site er address bar er pashe 🔒 → Site settings → Notifications → Allow. |
| Send korle "Edge Function setup baki" lekha ashe | C step hoyni — function deploy + secrets check koro. |
| Send korle "0 phone" lekha ashe | Keu ekhono bell diye On koreni — D step 1 age koro. |
| APK te ashe na | 1) Bell ON ache kina check koro (My Account card). 2) Firebase service account secret bosano ache kina (section F) + function redeploy hoyeche kina. 3) APK ta Firebase diye build kora kina — purono APK te bell chaple "notun APK lagbe" janabe. |

## Kivabe kaj kore

- Student bell chaple browser er PushManager subscription
  `push_subscriptions` e joma hoy (VAPID public key diye).
- Admin kichu add/edit korle `js/push-broadcast.js` broadcast row
  banay + Edge Function ke call kore (admin er login token diye).
- Edge Function shob subscription e VAPID diye encrypt kore push
  pathay; `sw.js` er `push` handler phone e notification dekhay,
  tap korle oi page e niye jay.
- Ekoi content 2 minute e ekadhik add/edit korle shudhu prothom ta
  jay (spam atkate). Banner add korle notification jay na.
- Community DM / message er phone notification ekhono nei —
  oita per-user push, alada kore korte hobe (chaile bolo).
