# [尾牙抽獎 Banquet Draw](https://lucky-draw.sectools.tw/)

在瀏覽器裡抽尾牙獎品：匯入名單、排獎項、投影開獎、未到場補抽，並留下可以重算的紀錄。名單不會上傳。

[操作指南與重算公式](guide.html)

- `engine.js`：SHA-256、名單解析、抽獎、撤銷、紀錄與核對。瀏覽器與 Node 共用，不碰畫面。
- `table.js`：圓桌、菜色和遮雨棚的原創 SVG。`stage.js`：大螢幕。`app.js`：主控台與儲存。
- 狀態存在 localStorage 的 `sectools-lucky-draw`。觀眾視窗（`#screen`）靠 storage 事件同步，只讀不寫。
- 紀錄格式為 `sectools-lucky-draw` 第 1 版。改動籤的編碼、資格規則或欄位順序會讓舊紀錄核對失敗，需要升版。

```sh
node --test tests/*.test.cjs
python3 -m http.server 8080 --bind 127.0.0.1
PW_CHANNEL=chrome node tests/journey.cjs   # 需要 Playwright，可用 TEST_URL 指定網址
```

GitHub Actions 測試通過後發布靜態檔案。程式碼以 [MIT License](LICENSE) 釋出。`assets/work-sans.woff2` 字型依 SIL Open Font License 使用，授權檔在 `assets/work-license.txt`，不在 MIT 範圍內。
