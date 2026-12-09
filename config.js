// ===== 旅程設定：要改人名、日期就改這裡 =====
export const TRIP = {
  title: '沖繩家族小旅行',
  eyebrow: 'OKINAWA',
  start: '2027-01-07', // 第一天
  days: 5,             // 共幾天
};

// 成員：id 不要改（資料會對不上），name / short 可以改
export const MEMBERS = [
  { id: 'yao',  name: '耀文', short: '耀', color: '#F6C453', img: 'avatars/yao.png' },
  { id: 'xuan', name: '萱',   short: '萱', color: '#F3A08B', img: 'avatars/xuan.png' },
  { id: 'sis',  name: '妹妹', short: '妹', color: '#9FD4E2', img: 'avatars/sis.png?v=3' },
  { id: 'mom',  name: '媽媽', short: '媽', color: '#C9B6EA', img: 'avatars/mom.png' },
  { id: 'dad',  name: '爸爸', short: '爸', color: '#A9D9BC', img: 'avatars/dad.png' },
];

// Firebase 設定：在 Firebase 主控台「專案設定 → 你的應用程式」複製貼上。
// 留 null 就是「示範模式」：資料只存在這支手機的瀏覽器。
export const FIREBASE_CONFIG = {
  apiKey: 'AIzaSyDCqA8E4i8t0dLr3F1FuNCfyt5CBLytRFc',
  authDomain: 'okinawa-trip-2027-a9346.firebaseapp.com',
  projectId: 'okinawa-trip-2027-a9346',
  storageBucket: 'okinawa-trip-2027-a9346.firebasestorage.app',
  messagingSenderId: '344761098101',
  appId: '1:344761098101:web:b62975a29bef2234403d3c',
};

// 解開 Google 地圖分享短連結的 Cloudflare Worker 網址（cloudflare/worker.js）
export const RESOLVER_URL = 'https://okinawa-link-resolver.ayao4life.workers.dev';
