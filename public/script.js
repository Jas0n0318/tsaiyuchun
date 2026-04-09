// 頁面切換邏輯
const navSlide = () => {
    const burger = document.querySelector('.burger');
    const nav = document.querySelector('.nav-links');
    const navLinks = document.querySelectorAll('.nav-links a');

    // 點擊選單連結後關閉選單 (手機版)
    navLinks.forEach(link => {
        link.addEventListener('click', () => {
            if (window.innerWidth <= 768) {
                nav.classList.remove('nav-active');
            }
            showPage(link.getAttribute('href').substring(1));
        });
    });

    // 漢堡選單切換
    burger.addEventListener('click', () => {
        nav.classList.toggle('nav-active');
    });
};

const showPage = (id) => {
    const pages = document.querySelectorAll('.page');
    pages.forEach(p => p.classList.remove('active'));
    
    const targetPage = document.getElementById(id) || document.getElementById('home');
    targetPage.classList.add('active');
    
    // 平滑滾動到頂部
    window.scrollTo({ top: 0, behavior: 'smooth' });
};

// 從 API 抓取資料並渲染
async function loadData() {
    try {
        const res = await fetch('/api/data');
        const data = await res.json();

        // 渲染網站標題、首頁背景與 Footer
        document.getElementById('site-title').innerText = data.siteTitle;
        document.getElementById('footer-name').innerText = data.artist.name;
        
        // 渲染首頁文字
        document.getElementById('home-hero-title').innerText = data.homeHeroTitle || '';
        document.getElementById('home-hero-subtitle').innerText = data.homeHeroSubtitle || '';

        if (data.homeHeroImage) {
            document.querySelector('.hero').style.backgroundImage = `linear-gradient(rgba(255,255,255,0.1), rgba(255,255,255,0.1)), url('${data.homeHeroImage}')`;
        }

        // 渲染 Artist 頁面
        document.getElementById('artist-name').innerText = data.artist.name;
        document.getElementById('artist-intro').innerHTML = data.artist.intro;
        if (data.artist.photo) {
            document.getElementById('artist-photo-container').innerHTML = `<img src="${data.artist.photo}" alt="Artist">`;
        } else {
            document.getElementById('artist-photo-container').innerHTML = `<div class="artist-placeholder">+</div>`;
        }

        // 渲染 Artwork 頁面 (包含補齊 3 個一組的邏輯)
        const artworkContainer = document.getElementById('artwork-container');
        artworkContainer.innerHTML = '';
        
        // 渲染現有作品
        data.artworks.forEach(art => {
            artworkContainer.innerHTML += `
                <a href="artwork-detail.html?id=${art.id}" class="artwork-item">
                    <img src="${art.image}" alt="${art.title}">
                    <div class="artwork-info">
                        <h3>${art.title}</h3>
                        <p>${art.year}</p>
                    </div>
                </a>
            `;
        });

        // 如果不足 3 個，或者不滿 3 的倍數，補齊空白外框
        const totalItems = data.artworks.length;
        const remainder = totalItems % 3;
        const minItems = 3; // 至少顯示三個
        
        let itemsToAdd = 0;
        if (totalItems < minItems) {
            itemsToAdd = minItems - totalItems;
        } else if (remainder !== 0) {
            // itemsToAdd = 3 - remainder; // 如果您希望總是補滿一頁 3 個，取消註解此行
        }

        for (let i = 0; i < itemsToAdd; i++) {
            artworkContainer.innerHTML += `
                <div class="artwork-placeholder">
                    <span>+</span>
                </div>
            `;
        }

        // 渲染 Exhibition 頁面
        const exhibitionContainer = document.getElementById('exhibition-container');
        exhibitionContainer.innerHTML = '';
        data.exhibitions.forEach(ex => {
            exhibitionContainer.innerHTML += `
                <div class="exhibition-item">
                    <div class="year">${ex.year}</div>
                    <div class="detail">${ex.title}</div>
                </div>
            `;
        });

        // 渲染 Contact 頁面
        document.getElementById('contact-email').innerText = data.contact.email;
        document.getElementById('contact-address').innerText = data.contact.address;

    } catch (error) {
        console.error('無法讀取資料:', error);
    }
}

// 隱藏後台按鈕監聽 (點擊 3 次觸發)
let clickCount = 0;
document.getElementById('admin-trigger').addEventListener('click', () => {
    clickCount++;
    if (clickCount >= 3) {
        clickCount = 0;
        const password = prompt("請輸入管理員密碼：");
        if (password) {
            fetch('/api/login', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ password })
            })
            .then(res => res.json())
            .then(data => {
                if (data.success) {
                    window.location.href = '/admin';
                } else {
                    alert("密碼錯誤");
                }
            });
        }
    }
});

// 初始化
window.onload = () => {
    loadData();
    navSlide();
    
    // 聯絡表單提交處理
    const contactForm = document.querySelector('.contact-form');
    if (contactForm) {
        contactForm.addEventListener('submit', async (e) => {
            e.preventDefault();
            
            const submitBtn = contactForm.querySelector('button');
            const originalBtnText = submitBtn.innerText;
            
            // 讀取欄位資料
            const name = document.getElementById('contact-name').value;
            const email = document.getElementById('contact-email-input').value;
            const message = document.getElementById('contact-message').value;

            try {
                // 顯示發送中狀態
                submitBtn.disabled = true;
                submitBtn.innerText = 'SENDING...';

                const res = await fetch('/api/contact', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ name, email, message })
                });
                
                const result = await res.json();
                
                if (result.success) {
                    alert('訊息已成功送出！');
                    contactForm.reset();
                } else {
                    alert('發送失敗: ' + (result.message || '請稍後再試'));
                }
            } catch (err) {
                console.error('發送錯誤:', err);
                alert('系統錯誤，請稍後再試。');
            } finally {
                submitBtn.disabled = false;
                submitBtn.innerText = originalBtnText;
            }
        });
    }

    // 根據 URL Hash 切換初始頁面，預設為 home
    const hash = window.location.hash.substring(1);
    showPage(hash || 'home');
};
