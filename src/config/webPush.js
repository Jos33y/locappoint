// ring1 part 2: browser notifications through Firebase Cloud Messaging, the same service that sends to
// the Android app. These values are public by design: Google ships them inside every website that uses
// Firebase. No analytics: only messaging is loaded.
export const FIREBASE_WEB = {
    apiKey: 'AIzaSyBJY8frizlTihtkv59zb_CDN6lOsKHbvME',
    authDomain: 'locappoint-1e27f.firebaseapp.com',
    projectId: 'locappoint-1e27f',
    storageBucket: 'locappoint-1e27f.firebasestorage.app',
    messagingSenderId: '206819284161',
    appId: '1:206819284161:web:378d58a414506ba250b040',
}

// The public half of the Web Push certificate (Firebase, Cloud Messaging, Web Push certificates).
export const WEB_PUSH_KEY = 'BPjLL0vnEkNDZ_81GzzpWbyJlOIb8BLBY1qnSMJJjzgtF0-TJbE1AEfISxZf8x3iBFVOnepq2LowUo5uNIFhmVM'

// The background script that shows a notification while LocAppoint is closed (public/push-sw.js).
export const PUSH_WORKER = '/push-sw.js'
