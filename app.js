// app.js - 定着確認 と SQLドリル の表示 & 判定を行う

const establishedUrl = 'established_list.json';
const drillUrl = 'drill_list.json';
// DB 初期化 SQL: 複数のファイルを順番に読み込む
const dbInitSqlFiles = ['s_characters.sql', 's_users.sql'];

let SQLLib = null; // sql.js ライブラリオブジェクト
let db = null; // in-memory DB

function $id(id){ return document.getElementById(id); }

async function init(){
  // ボタン
  $id('resetBtn').addEventListener('click', resetAll);

  // sql.js を初期化して DB を作る（drill 用）
  try{
    SQLLib = await initSqlJs({ locateFile: file => 'https://cdnjs.cloudflare.com/ajax/libs/sql.js/1.6.2/' + file });
    db = new SQLLib.Database();
    
    // テーブル定義を先に作成
    const createSCharacters = `CREATE TABLE IF NOT EXISTS s_characters(
      id INTEGER PRIMARY KEY,
      name TEXT,
      job TEXT,
      level INTEGER,
      buff REAL,
      guild TEXT,
      last_login_at TEXT,
      created_on TEXT
    );`;
    const createSUsers = `CREATE TABLE IF NOT EXISTS s_users(
      id INTEGER PRIMARY KEY,
      name TEXT,
      age INTEGER
    );`;
    
    try{
      db.run(createSCharacters);
      db.run(createSUsers);
    }catch(e){ console.warn('テーブル作成エラー', e); }
    
    // DB 初期化 SQL を複数ファイルから読み込み
    for(const sqlFile of dbInitSqlFiles){
      try{
        const resp = await fetch(sqlFile);
        if(resp.ok){
          const sql = await resp.text();
          if(sql && sql.trim()){
            db.run(sql);
            console.log(`${sqlFile} を読み込みました`);
          }
        }
      }catch(e){
        console.warn(`${sqlFile} の読み込みに失敗しました。`, e);
      }
    }
    
    console.log('SQL.js initialized, DB ready');
  }catch(e){
    console.warn('SQL.js の初期化に失敗しました。SQL ドリルの実行ができません。', e);
    SQLLib = null;
    db = null;
  }

  // JSON 読み込み
  const [established, drill] = await Promise.all([fetch(establishedUrl).then(r=>r.json()), fetch(drillUrl).then(r=>r.json())]);
  renderEstablished(established);
  renderDrill(drill);
}

function groupById(list){
  const map = new Map();
  list.forEach(item => {
    const id = item.id ?? '未定義';
    if(!map.has(id)) map.set(id, []);
    map.get(id).push(item);
  });
  return map;
}

function renderEstablished(list){
  const container = $id('establishedContainer');
  container.innerHTML='';
  const grouped = groupById(list);
  for(const [lectureId, items] of grouped.entries()){
    const lectureDiv = document.createElement('div');
    lectureDiv.className='lecture';
    const h = document.createElement('h3');
    h.textContent = `第${lectureId}回の講義`;
    lectureDiv.appendChild(h);

    items.forEach((item, idx) => {
      const q = document.createElement('div'); q.className='q';
      const p = document.createElement('p'); p.innerHTML = `<strong>Q${idx+1}.</strong> ${formatQuestion(item.question)}`;
      q.appendChild(p);
      if(item.code){
        const pre = document.createElement('pre'); pre.className='code-block'; pre.textContent = item.code;
        q.appendChild(pre);
      }
      if(item.choices && item.choices.length){
        const choices = document.createElement('div'); choices.className='meta'; choices.textContent = '選択肢: ' + item.choices.join(' / ');
        q.appendChild(choices);
      }

      const row = document.createElement('div'); row.className='input-row';
      const input = document.createElement('input'); input.type='text'; input.placeholder='答えを入力してください';
      input.dataset.answer = item.answer ?? '';
      if(item.another) input.dataset.another = item.another;
      const btn = document.createElement('button'); btn.className='small-btn'; btn.textContent='回答を確認する';
      const result = document.createElement('div'); result.className='result'; result.style.display='none';
      const answerBox = document.createElement('div'); answerBox.className='answer-box'; answerBox.style.display='none';
      row.appendChild(input); row.appendChild(btn);
      q.appendChild(row);
      q.appendChild(result);
      q.appendChild(answerBox);

      btn.addEventListener('click', ()=>{
        const user = input.value.trim();
        const correct = (item.answer ?? '').toString().trim();
        const another = (item.another ?? '').toString().trim();
        // 空欄で押されたら正解表示のみ
        if(user === ''){
          showAnswerOnly(result, answerBox, correct, item.explanation);
          return;
        }
        // 判定（単純比較、トリム）
        const ok = (user === correct) || (another && user === another);
        if(ok){
          showResult(result, answerBox, true, correct, item.explanation);
        }else{
          showResult(result, answerBox, false, correct, item.explanation);
        }
      });

      lectureDiv.appendChild(q);
    });

    container.appendChild(lectureDiv);
  }
}

function renderDrill(list){
  const container = $id('drillContainer');
  container.innerHTML='';
  const grouped = groupById(list);
  for(const [lectureId, items] of grouped.entries()){
    const lectureDiv = document.createElement('div');
    lectureDiv.className='lecture';
    const h = document.createElement('h3');
    h.textContent = `第${lectureId}回の講義`;
    lectureDiv.appendChild(h);

    items.forEach((item, idx) => {
      const q = document.createElement('div'); q.className='q';
      const p = document.createElement('p'); p.innerHTML = `<strong>Q${idx+1}.</strong> ${formatQuestion(item.question)}`;
      q.appendChild(p);

      // ファイル名表示エリア
      if(item.filename){
        const filenameDiv = document.createElement('div');
        filenameDiv.className = 'filename-display';
        filenameDiv.textContent = `${lectureId}/${item.filename}`;
        q.appendChild(filenameDiv);
      }

      // ヒント表示エリア（初期は非表示）
      const hintBox = document.createElement('div');
      hintBox.className = 'hint-box';
      hintBox.style.display = 'none';
      const hintTitle = document.createElement('p');
      hintTitle.innerHTML = '<strong>💡 ヒント: 期待する出力</strong>';
      hintBox.appendChild(hintTitle);
      if(item.hint){
        hintBox.innerHTML += textToTableHtml(item.hint);
      }
      q.appendChild(hintBox);

      // SQL エディタ（行番号付き + シンタックスハイライト）
      const editorWrap = document.createElement('div'); editorWrap.className='sql-editor';
      const gutter = document.createElement('div'); gutter.className='gutter';
      const editorContainer = document.createElement('div'); editorContainer.className='editor-container';
      const highlightLayer = document.createElement('div'); highlightLayer.className='highlight-layer';
      const ta = document.createElement('textarea'); ta.className='sql-input'; ta.placeholder='ここに SQL を入力して実行します。例: SELECT name FROM employees;';
      ta.setAttribute('spellcheck', 'false');
      ta.setAttribute('autocomplete', 'off');
      ta.setAttribute('autocorrect', 'off');
      ta.setAttribute('autocapitalize', 'off');
      ta.dataset.hint = item.hint ?? '';
      if(item.another) ta.dataset.another = item.another;
      if(item.explanation) ta.dataset.explanation = item.explanation;
      if(item.filename) ta.dataset.filename = item.filename;
      editorContainer.appendChild(highlightLayer);
      editorContainer.appendChild(ta);
      editorWrap.appendChild(gutter);
      editorWrap.appendChild(editorContainer);

      const btn = document.createElement('button'); btn.className='small-btn'; btn.textContent='実行して判定';
      const btnClear = document.createElement('button'); btnClear.className='small-btn'; btnClear.textContent='クリア';
      const btnHint = document.createElement('button'); btnHint.className='small-btn'; btnHint.textContent='💡 ヒント';
      const btnShowAnswer = document.createElement('button'); btnShowAnswer.className='small-btn'; btnShowAnswer.textContent=' 解答例を確認する';
      const ctrlWrap = document.createElement('div'); ctrlWrap.className='input-row';
      const ctrlInner = document.createElement('div'); ctrlInner.className='editor-controls';
      ctrlInner.appendChild(btn);
      ctrlInner.appendChild(btnClear);
      ctrlInner.appendChild(btnHint);
      ctrlInner.appendChild(btnShowAnswer);
      ctrlWrap.appendChild(ctrlInner);

      const result = document.createElement('div'); result.className='result'; result.style.display='none';
      const answerBox = document.createElement('div'); answerBox.className='answer-box'; answerBox.style.display='none';

      q.appendChild(editorWrap);
      q.appendChild(ctrlWrap);
      q.appendChild(result);
      q.appendChild(answerBox);

      // 行番号更新
      function updateGutter(){
        const lines = ta.value.split('\n').length;
        const arr = [];
        for(let i=1;i<=lines;i++) arr.push(i);
        // 末尾に余分な改行を残さない
        gutter.textContent = arr.join('\n');
      }
      
      // シンタックスハイライト
      function highlightSQL(code){
        const keywords = /\b(SELECT|FROM|WHERE|INSERT|UPDATE|DELETE|CREATE|DROP|ALTER|TABLE|INTO|VALUES|SET|AND|OR|NOT|NULL|AS|ON|JOIN|LEFT|RIGHT|INNER|OUTER|GROUP|BY|ORDER|ASC|DESC|LIMIT|OFFSET|HAVING|DISTINCT|COUNT|SUM|AVG|MAX|MIN|LIKE|IN|BETWEEN|CASE|WHEN|THEN|ELSE|END|UNION|ALL)\b/gi;
        const strings = /('([^'\\]|\\.)*'|"([^"\\]|\\.)*")/g;
        const comments = /(--[^\n]*)/g;
        
        let highlighted = escapeHtml(code);
        // コメント
        highlighted = highlighted.replace(comments, '<span class="comment">$1</span>');
        // 文字列
        highlighted = highlighted.replace(strings, '<span class="string">$1</span>');
        // キーワード
        highlighted = highlighted.replace(keywords, '<span class="keyword">$&</span>');
        
        return highlighted;
      }
      
      function updateHighlight(){
        highlightLayer.innerHTML = highlightSQL(ta.value);
        // スクロール同期
        highlightLayer.scrollTop = ta.scrollTop;
        highlightLayer.scrollLeft = ta.scrollLeft;
      }
      
      // 高さを自動調整
      function autoResize(){
        ta.style.height = 'auto'; // 一旦リセット
        const scrollHeight = ta.scrollHeight;
        const minHeight = 120; // 最小の高さ（px）
        const maxHeight = 600; // 最大の高さ（px）
        const newHeight = Math.max(minHeight, Math.min(scrollHeight, maxHeight));
        ta.style.height = newHeight + 'px';
        highlightLayer.style.height = newHeight + 'px';
      }
      
      updateGutter();
      updateHighlight();
      autoResize();
      
      ta.addEventListener('input', ()=>{ 
        updateGutter(); 
        updateHighlight();
        autoResize(); 
      });
      
      // スクロール同期（縦方向のみ）
      ta.addEventListener('scroll', ()=>{ 
        gutter.style.transform = `translateY(-${ta.scrollTop}px)`;
        updateHighlight();
      });

      btnClear.addEventListener('click', ()=>{ 
        ta.value=''; 
        updateGutter(); 
        updateHighlight(); // ハイライトもクリア
        autoResize();
        // 結果と答えも消す
        result.style.display='none'; 
        result.className='result'; 
        result.textContent='';
        answerBox.style.display='none'; 
        answerBox.innerHTML='';
        ta.focus(); 
      });

      btnHint.addEventListener('click', ()=>{
        if(hintBox.style.display === 'none'){
          hintBox.style.display = 'block';
          btnHint.textContent = '💡 ヒントを隠す';
        }else{
          hintBox.style.display = 'none';
          btnHint.textContent = '💡 ヒント';
        }
      });

      btnShowAnswer.addEventListener('click', async ()=>{
        const filename = ta.dataset.filename;
        if(!filename){
          alert('解答例ファイルが指定されていません。');
          return;
        }
        const lectureIdPadded = String(lectureId).padStart(2, '0');
        const filepath = `${lectureIdPadded}/drill/${filename}`;
        try{
          const resp = await fetch(filepath);
          if(resp.ok){
            const sqlCode = await resp.text();
            ta.value = sqlCode.trim();
            updateGutter();
            updateHighlight();
            autoResize();
            ta.focus();
          }else{
            alert(`解答例ファイル ${filepath} が見つかりません。`);
          }
        }catch(e){
          console.error('解答例読み込みエラー:', e);
          alert(`解答例の読み込みに失敗しました: ${e.message}`);
        }
      });

      btn.addEventListener('click', async ()=>{
        const userSql = ta.value.trim();
        const hint = (ta.dataset.hint ?? '').toString();
        const another = (ta.dataset.another ?? '').toString();
        const explanation = (ta.dataset.explanation ?? '').toString();
        
        if(!SQLLib || !db){
          result.style.display='block'; 
          result.className='result wrong'; 
          result.textContent = 'SQL 実行環境が初期化されていません。';
          answerBox.style.display='none';
          return;
        }

        if(userSql === ''){
          result.style.display='block'; 
          result.className='result wrong'; 
          result.textContent = 'SQLを入力してください。';
          answerBox.style.display='none';
          return;
        }

        // 実行して出力を整形
        try{
          const res = db.exec(userSql);
          let out = '';
          let tableHtml = '';
          if(res.length === 0){
            out = '';
          }else{
            const r = res[0];
            out += r.columns.join('\t') + '\n';
            r.values.forEach(row => {
              out += row.map(v => v === null ? 'NULL' : v.toString()).join('\t') + '\n';
            });
            out = out.replace(/\n$/,'');

            tableHtml += '<table class="output-table"><thead><tr>' + r.columns.map(c=>`<th>${escapeHtml(c)}</th>`).join('') + '</tr></thead><tbody>';
            r.values.forEach(row => {
              tableHtml += '<tr>' + row.map(v=>`<td>${escapeHtml(v===null? 'NULL' : v.toString())}</td>`).join('') + '</tr>';
            });
            tableHtml += '</tbody></table>';
          }

          const ok = normalizeForCompare(out) === normalizeForCompare(hint) || (another && normalizeForCompare(out) === normalizeForCompare(another));
          if(ok){
            // 正解 - 解答例のSQLを読み込んで表示
            result.style.display='block';
            result.className='result correct';
            result.innerHTML = '<strong>✅ 正解!</strong><br>あなたの出力結果:';
            result.innerHTML += tableHtml;
            
            // 解答例のSQLファイルを読み込み
            const filename = ta.dataset.filename;
            const lectureIdPadded = String(lectureId).padStart(2, '0');
            const sqlFilePath = `${lectureIdPadded}/drill/${filename}`;
            
            fetch(sqlFilePath)
              .then(resp => {
                if(!resp.ok) throw new Error('ファイルが見つかりません');
                return resp.text();
              })
              .then(sqlText => {
                answerBox.style.display='block';
                answerBox.innerHTML = '<strong>📝 解答例:</strong><br><pre style="background:#f4f4f4; padding:8px; border-radius:4px; overflow-x:auto;"><code>' + escapeHtml(sqlText) + '</code></pre>';
                if(another) answerBox.innerHTML += '<br><strong>別解:</strong><br>' + escapeHtml(another);
                if(explanation) answerBox.innerHTML += '<br><strong>解説:</strong><br>' + escapeHtml(explanation);
              })
              .catch(err => {
                answerBox.style.display='block';
                answerBox.innerHTML = '<strong>⚠️ 解答例の読み込みに失敗しました</strong><br>' + escapeHtml(err.message);
              });
          }else{
            // 不正解
            result.style.display='block';
            result.className='result wrong';
            result.innerHTML = '<strong>❌ 不正解</strong><br>あなたの出力結果:';
            result.innerHTML += tableHtml;
            answerBox.style.display='none';
          }
        }catch(e){
          result.style.display='block';
          result.className='result wrong';
          result.textContent = 'エラー: ' + e.message;
          answerBox.style.display='none';
        }
      });

      lectureDiv.appendChild(q);
    });

    container.appendChild(lectureDiv);
  }
}

function showAnswerOnly(resultEl, answerBox, correct, explanation){
  resultEl.style.display='none';
  answerBox.style.display='block';
  const correctTableHtml = textToTableHtml(correct);
  let html = '<div><strong>期待される答え（テーブル）:</strong>' + correctTableHtml + '</div>';
  if(explanation) html += '<div class="output-pre"><strong>解説:</strong>\n' + escapeHtml(explanation) + '</div>';
  answerBox.innerHTML = html;
}

function showResult(resultEl, answerBox, isCorrect, correct, explanation, actualOutput, tableHtml){
  resultEl.style.display='block';
  resultEl.className = isCorrect ? 'result correct' : 'result wrong';
  resultEl.textContent = isCorrect ? '正解です' : (actualOutput ? `出力が期待と異なります` : '不正解です');
  answerBox.style.display='block';
  // 期待値（テーブル形式）
  const correctTableHtml = textToTableHtml(correct);
  let html = '<div><strong>期待される答え（テーブル）:</strong>' + correctTableHtml + '</div>';
  // 実際の出力（テーブルがあればテーブル表示、それ以外はプレ）
  if(tableHtml){
    html += '<div><strong>あなたの出力（テーブル）:</strong>' + tableHtml + '</div>';
  }else if(actualOutput !== undefined){
    html += '<div class="output-pre"><strong>あなたの出力:</strong>\n' + escapeHtml(actualOutput) + '</div>';
  }
  if(explanation) html += '<div class="output-pre"><strong>解説:</strong>\n' + escapeHtml(explanation) + '</div>';
  answerBox.innerHTML = html;
}

function textToTableHtml(text){
  // タブ区切りテキストを HTML テーブルに変換
  if(!text || !text.trim()) return '<p>（データなし）</p>';
  const lines = text.trim().split('\n');
  if(lines.length === 0) return '<p>（データなし）</p>';
  const headers = lines[0].split('\t');
  const rows = lines.slice(1);
  let html = '<table class="output-table"><thead><tr>';
  headers.forEach(h => { html += `<th>${escapeHtml(h)}</th>`; });
  html += '</tr></thead><tbody>';
  rows.forEach(row => {
    const cells = row.split('\t');
    html += '<tr>';
    cells.forEach(c => { html += `<td>${escapeHtml(c)}</td>`; });
    html += '</tr>';
  });
  html += '</tbody></table>';
  return html;
}

function resetAll(){
  // 全ての input と textarea をクリアし、結果表示を閉じる
  document.querySelectorAll('input[type="text"]').forEach(i=>{ i.value=''; });
  document.querySelectorAll('textarea').forEach(t=>{ 
    t.value=''; 
    // 高さをリセット
    t.style.height = '120px';
  });
  // ガターをリセット
  document.querySelectorAll('.gutter').forEach(g=>{ 
    g.textContent = '1'; 
    g.style.transform = 'translateY(0)';
  });
  // ハイライトレイヤーをクリア
  document.querySelectorAll('.highlight-layer').forEach(h=>{ 
    h.innerHTML = ''; 
    h.style.height = '120px';
  });
  document.querySelectorAll('.result').forEach(r=>{ r.style.display='none'; r.className='result'; r.textContent=''; });
  document.querySelectorAll('.answer-box').forEach(a=>{ a.style.display='none'; a.textContent=''; });
}

function normalizeForCompare(s){
  if(s === null || s === undefined) return '';
  // 改行は LF に統一、行末空白トリム
  // タブは保持し、連続するスペースのみを単一スペースに変換
  return s.toString()
    .replace(/\r\n?/g,'\n')
    .split('\n')
    .map(line => {
      // 各行をタブで分割して、数値を正規化
      return line.split('\t').map(cell => {
        const trimmed = cell.trim();
        // 数値かどうかをチェック（整数または小数）
        if(/^-?\d+(\.\d+)?$/.test(trimmed)){
          const num = parseFloat(trimmed);
          // 整数の場合はそのまま、小数の場合は末尾のゼロを削除
          return num.toString();
        }
        return trimmed;
      }).join('\t');
    })
    .join('\n')
    .trim();
}

function escapeHtml(str){
  if(!str) return '';
  return str.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
}

function formatQuestion(text){
  if(!text) return '';
  // バッククォートで囲まれた部分を <code> タグに変換
  let escaped = escapeHtml(text);
  escaped = escaped.replace(/`([^`]+)`/g, '<code>$1</code>');
  return escaped;
}

// 初期化
window.addEventListener('DOMContentLoaded', init);
