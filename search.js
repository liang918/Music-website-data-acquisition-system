function parseLrc(lrcText) {
    const regex = /\[(\d{2}):(\d{2})\.(\d{2,3})\](.*)/g;
    const lrc = [];
    let m;
    while ((m = regex.exec(lrcText)) !== null) {
        const min = +m[1], sec = +m[2], cent = +m[3];
        const t = min * 60 + sec + cent / 100;
        lrc.push({ time: t, text: m[4].trim() });
    }
    return lrc.sort((a, b) => a.time - b.time);
}
const userAgents = [
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
    'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36',
    'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36'
];
// 搜索函数 - 使用 fetch API 替代 axios
async function searchSongs(keyword) {
    try {
        const params = new URLSearchParams({ page: '0', keyword: keyword.trim() });
        const headers = {
            'User-Agent': userAgents[Math.floor(Math.random() * userAgents.length)],
            'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8'
        };

        const response = await fetch(`https://yyfang.top/search?${params}`, {
            headers: headers,
            credentials: 'include'
        });

        if (!response.ok) {
            throw new Error(`HTTP error! status: ${response.status}`);
        }

        const html = await response.text();

        // 使用 DOMParser 替代 cheerio
        const parser = new DOMParser();
        const doc = parser.parseFromString(html, 'text/html');
        const results = [];

        const links = doc.querySelectorAll('a[href^="/music/info.html?id="]');
        links.forEach((el) => {
            const cover = el.querySelector('img')?.getAttribute('src')?.trim() || '';
            const divs = el.querySelectorAll('.song_info div');
            const title = divs[0]?.textContent.trim() || '';
            const artist = divs[1]?.textContent.trim() || '';
            const url = 'https://yyfang.top' + el.getAttribute('href');

            if (title) results.push({ title, artist, cover, url });
        });

        return results;
    } catch (err) {
        throw new Error('请求失败：' + err.message);
    }
}

// 渲染搜索结果到页面
function renderResults(results) {
    const resultsContainer = document.getElementById('searchResults');

    if (results.length === 0) {
        resultsContainer.innerHTML = '<p class="no-results">未找到相关歌曲</p>';
        return;
    }

    let html = `<p class="results-count">共找到 ${results.length} 条结果：</p>`;
    html += '<ul class="song-list">';

    results.forEach((song, index) => {
        html += `
        <li class="song-item" ondblclick="play_music('${song.url}','${song.cover}','${song.title}','${song.artist}')">
            <div class="song-rank">${index + 1}</div>
            ${song.cover ? `<img class="song-cover" src="${song.cover}" alt="${song.title}">` : ''}
            <div class="song-info">
                <div class="song-title">${song.title}</div>
                <div class="song-artist">${song.artist}</div>
            </div>
            <div class="song-actions">
            <img src="./image/dowload.png" alt="下载" class="download-btn" onclick="download_music('${song.url}')">               
            </div>
        </li>
    `;
    });

    html += '</ul>';
    resultsContainer.innerHTML = html;

    // 添加事件监听
    addEventListeners();
}
//歌词
async function get_music_word(song_url) {
    //console.log('播放音乐->', song_url);
    const res = await fetch(song_url);
    if (!res.ok) throw new Error('网络响应失败:' + res.status);
    const html = await res.text();

    // 提取歌词
    const lyrics = extractLyricsFromHTML(html);
    //console.log('歌词提取结果:', lyrics);
    return lyrics;
}

function extractLyricsFromHTML(html) {
    const scriptMatch = html.match(/<script[^>]*>([\s\S]*?)<\/script>/gi);
    if (!scriptMatch) return null;

    let raw = null;
    for (const tag of scriptMatch) {
        const m = tag.match(/const detailJson\s*=\s*'([^']+)'/);
        if (m) {
            raw = m[1];
            break;
        }
    }
    if (!raw) return null;

    const cleaned = raw
        .replace(/^'|'$/g, '')   // 剥掉首/尾单引号
        .replace(/\\"/g, '"')    // 把 \" 变成 "
        .replace(/\\\\/g, '\\'); // 把 \\ 变成 \

    try {
        const detail = JSON.parse(cleaned);
        const lrcList = detail.music_lrclist;
        if (!Array.isArray(lrcList)) return null;

        // 格式化成 LRC（[mm:ss.xx]歌词）
        const lrcLines = lrcList.map(item => {
            const time = parseFloat(item.time);
            const minutes = Math.floor(time / 60);
            const seconds = Math.floor(time % 60);
            const centisec = Math.floor((time % 1) * 100);
            const stamp = `[${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}.${String(centisec).padStart(2, '0')}]`;
            return `${stamp}${item.lineLyric}`;
        });

        return lrcLines.join('\n');
    } catch (e) {
        console.error('解析歌词失败:', e);
        return null;
    }
}
// 获取音频真实播放地址
async function getAudioPlayUrl(musicId) {
    //https://yyfang.top/audio/play?id=47317561
    const response = await fetch(`https://yyfang.top/audio/play?id=${musicId}`);
    const music_url = await response.text();
    //console.log('歌曲链接:', music_url);
    return music_url;
}

function extractIdFromUrl(song_url) {
    const url = new URL(song_url);
    const idValue = url.searchParams.get('id');
    const musicId = idValue.split('_')[1];
    //console.log('歌曲ID:', musicId);
    return musicId;
}

async function other(photo_url, song_name, song_artist) {
    document.getElementById('currentCover').src = photo_url;
    document.getElementById('currentTitle').innerText = song_name;
    document.getElementById('currentArtist').innerText = song_artist;
}
async function play_music(song_url, photo_url, song_name, song_artist) {
    await other(photo_url, song_name, song_artist);
    try {
        console.log('播放音乐->', song_url);

        // 1. 拿歌词
        const lyrics = await get_music_word(song_url);

        const firstLine = lyrics.split('\n')[0];
        const title = firstLine.replace(/\[\d{2}:\d{2}\.\d{2}\]/, '');
        document.getElementById('title_song').textContent = title;

        // 2. 拿音乐 ID
        const musicId = extractIdFromUrl(song_url);

        // 3. 拿音频真实地址（声明提前）
        const audioUrl = await getAudioPlayUrl(musicId);
        console.log('音频地址:', audioUrl);

        // 4. 解析歌词并注入
        const lrcArr = parseLrc(lyrics || '暂无歌词');
        injectLyrics(lrcArr);

        // 5. 设置播放器
        const audio = document.getElementById('audioPlayer');
        audio.src = audioUrl;
        audio.currentTime = 0;

        // 6. 播放 + 同步
        audio.play();
        audio.ontimeupdate = () => syncLyrics(audio.currentTime, lrcArr);
        document.getElementById('playButton').src = './image/stop.png';

    } catch (err) {
        console.error('播放失败:', err);
        alert('播放失败，请重试');
    }
}


function injectLyrics(lrcArr) {
    const ul = document.getElementById('lyricsList');
    ul.innerHTML = lrcArr.map(line => `<li>${line.text || '...'}</li>`).join('');
}

function syncLyrics(curTime, lrcArr) {
    if (!lrcArr.length) return;
    let i = 0;
    // 二分找当前行
    for (let l = 0, r = lrcArr.length - 1; l <= r;) {
        const mid = (l + r) >> 1;
        if (lrcArr[mid].time <= curTime) { i = mid; l = mid + 1; }
        else r = mid - 1;
    }
    const li = document.querySelectorAll('#lyricsList li');
    if (!li[i]) return;
    li.forEach(node => node.classList.remove('active'));
    li[i].classList.add('active');
    // 自动滚动到中间
    li[i].scrollIntoView({ block: 'center', behavior: 'smooth' });
}
async function download_music(song_url) {
    try {
        if (!confirm('确定要下载这首歌曲吗？')) {
            return;            // 用户取消下载
        }

        const musicId = extractIdFromUrl(song_url);

        const audioUrl = await getAudioPlayUrl(musicId);
        console.log('音频地址:', audioUrl);

        const link = document.createElement('a');
        link.href = audioUrl;
        link.download = '';
        link.target = '_blank';
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
    } catch (err) {
        console.error('下载失败:', err);
        alert('下载失败，请重试');
    }
}

// 添加事件监听函数
function addEventListeners() {
    // 播放按钮点击事件
    const playButtons = document.querySelectorAll('.play-btn');
    playButtons.forEach((button, index) => {
        button.addEventListener('click', function () {
            // 这里可以添加播放逻辑
            console.log('播放歌曲:', index + 1);
        });
    });

    // 收藏按钮点击事件
    const favoriteButtons = document.querySelectorAll('.favorite-btn');
    favoriteButtons.forEach((button, index) => {
        button.addEventListener('click', function () {
            // 切换收藏状态
            if (this.style.color === 'red') {
                this.style.color = '#ccc';
                console.log('取消收藏:', index + 1);
            } else {
                this.style.color = 'red';
                console.log('收藏歌曲:', index + 1);
            }
        });
    });
}


document.querySelector('.control-btn.play').addEventListener('click', () => {
    const audio = document.getElementById('audioPlayer');
    if (audio.paused) {
        audio.play();
        document.querySelector('.control-btn.play').src = './image/stop.png';
    } else {
        audio.pause();
        document.querySelector('.control-btn.play').src = './image/play.png';
    }
});

// 页面加载完成后绑定事件
document.addEventListener('DOMContentLoaded', function () {
    const searchInput = document.getElementById('searchInput');
    const searchButton = document.getElementById('searchButton');

    // 点击搜索按钮
    searchButton.addEventListener('click', async function () {
        const keyword = searchInput.value.trim();
        if (!keyword) {
            alert('请输入歌曲名称');
            return;
        }

        try {
            // 显示加载状态
            document.getElementById('searchResults').innerHTML = '<p class="loading">搜索中...</p>';

            // 执行搜索
            const results = await searchSongs(keyword);

            // 渲染结果
            renderResults(results);
        } catch (error) {
            document.getElementById('searchResults').innerHTML = `<p class="no-results">搜索失败: ${error.message}</p>`;
        }
    });

    // 回车键搜索
    searchInput.addEventListener('keypress', function (e) {
        if (e.key === 'Enter') {
            searchButton.click();
        }
    });
});

/* ========== 进度条 ========== */
const audio = document.getElementById('audioPlayer');
const fill = document.getElementById('progressFill');
const dot = document.getElementById('progressDot');
const bar = document.getElementById('progressBar');
const curT = document.getElementById('curTime');
const totT = document.getElementById('totalTime');

// 格式化秒 → mm:ss
function fmt(t) { const m = Math.floor(t / 60), s = Math.floor(t % 60); return `${m}:${s < 10 ? '0' + s : s}`; }

// 更新进度条 / 时间
audio.addEventListener('timeupdate', () => {
    const p = audio.currentTime / audio.duration || 0;
    fill.style.width = (p * 100) + '%';
    dot.style.left = (p * 100) + '%';
    curT.textContent = fmt(audio.currentTime);
});

// 总时长
audio.addEventListener('loadedmetadata', () => {
    totT.textContent = fmt(audio.duration);
});

// 点击 / 拖拽跳转
function seek(e) {
    const r = bar.getBoundingClientRect();
    const p = Math.max(0, Math.min(1, (e.clientX - r.left) / r.width));
    audio.currentTime = p * audio.duration;
}
bar.addEventListener('click', seek);
let dragging = false;
bar.addEventListener('mousedown', () => dragging = true);
window.addEventListener('mouseup', () => dragging = false);
window.addEventListener('mousemove', (e) => {
    if (dragging) seek(e);
});

// 音乐播放结束事件监听
audio.addEventListener('ended', () => {
    document.getElementById('playButton').src = './image/play.png';
});
