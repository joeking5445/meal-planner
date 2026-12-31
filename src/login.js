// The login screen. Messages are fixed text from worker.js, never what someone typed.
export const loginPage = (message = '', form = true) => `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><title>Family meals</title>
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<meta name="theme-color" content="#431538"><meta name="apple-mobile-web-app-capable" content="yes"><meta name="apple-mobile-web-app-title" content="Meals"><meta name="apple-mobile-web-app-status-bar-style" content="black-translucent">
<link rel="apple-touch-icon" href="/icon-180.png"><link rel="icon" href="/icon-180.png"><link rel="manifest" href="/manifest.webmanifest">
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Figtree:wght@400;600&family=Gabarito:wght@600&display=swap">
<style>*{box-sizing:border-box}body{margin:0;min-height:100dvh;display:grid;place-items:center;padding:24px;background:#431538;color:#fff;font:16px/1.5 Figtree,system-ui,sans-serif}
main{width:min(360px,100%)}h1{font:600 38px/1.1 Gabarito,Figtree,sans-serif;margin:0 0 22px}label{display:block;margin-bottom:6px}
input,button{width:100%;min-height:50px;border:0;border-radius:12px;font:inherit;padding:0 16px}input{background:#5b2a4e;color:#fff}button{background:#f0c8cf;color:#2a0f24;font-weight:600;margin-top:12px;cursor:pointer}
:focus-visible{outline:3px solid #fff;outline-offset:2px}p{background:#5b2a4e;border-radius:12px;padding:12px 16px;margin:0 0 16px}</style></head>
<body><main><h1>Family meals</h1>${message ? `<p role="alert">${message}</p>` : ''}${form ? `<form method="post" action="/login"><label for="p">Password</label><input id="p" name="password" type="password" autocomplete="current-password" required autofocus><button>Log in</button></form>` : ''}</main></body></html>`;
