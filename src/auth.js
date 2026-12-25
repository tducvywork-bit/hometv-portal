// Đăng nhập Google bằng Firebase Auth. Đóng gói thành ../auth.js bằng build.sh.
import { initializeApp } from 'firebase/app';
import { getAuth, GoogleAuthProvider, signInWithPopup, onAuthStateChanged, signOut } from 'firebase/auth';

window.LOGIN = {
  start(cfg, changed) {
    this.auth = getAuth(initializeApp({ apiKey: cfg.a, authDomain: cfg.d }));
    this.auth.languageCode = 'vi';
    onAuthStateChanged(this.auth, changed);
  },
  signIn() {
    const p = new GoogleAuthProvider(); p.setCustomParameters({ prompt: 'select_account' });
    return signInWithPopup(this.auth, p);
  },
  signOut() { return signOut(this.auth); },
  token() { return this.auth.currentUser ? this.auth.currentUser.getIdToken() : Promise.reject(new Error('Hãy đăng nhập lại')); }
};
