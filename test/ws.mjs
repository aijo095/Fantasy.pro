// يفحص بروتوكول Mozilla مباشرة
const w = new WebSocket('wss://push.services.mozilla.com/'); const s = (o) => { console.log('>', JSON.stringify(o).slice(0, 120)); w.send(JSON.stringify(o)); };
w.onopen = () => s(process.argv[3] === 'empty' ? { messageType: 'hello', uaid: '', use_webpush: true } : { messageType: 'hello', use_webpush: true });
w.onmessage = (m) => { console.log('<', String(m.data).slice(0, 260)); const d = JSON.parse(m.data); if (d.messageType === 'hello') s({ messageType: 'register', channelID: crypto.randomUUID(), key: process.argv[2] }); else process.exit(); };
w.onclose = (e) => { console.log('closed', e.code, e.reason); process.exit(); }; w.onerror = (e) => console.log('err', e.message || ''); setTimeout(() => process.exit(), 12000);
