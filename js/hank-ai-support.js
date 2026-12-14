(function() {
    // Prevent double initialization
    if (window.HankAiSupport) return;
    window.HankAiSupport = true;

    // Configuration
    const CONFIG = {
        chatUrl: '/gpt.html',
        buttonIcon: '/images/Hank-Robotics-Logo-PNG.png',
        headerLogo: '/images/HR-Web-logo-n43.png',
        primaryColor: '#000000',
        accentColor: '#e5f937'
    };

    // Inject Styles
    const style = document.createElement('style');
    style.textContent = `
        @keyframes hank-pop-in {
            0% { transform: scale(0) rotate(-45deg); opacity: 0; }
            70% { transform: scale(1.1) rotate(5deg); }
            100% { transform: scale(1) rotate(0); opacity: 1; }
        }

        @keyframes hank-pulse {
            0% { box-shadow: 0 0 0 0 rgba(229, 249, 55, 0.4); }
            70% { box-shadow: 0 0 0 15px rgba(229, 249, 55, 0); }
            100% { box-shadow: 0 0 0 0 rgba(229, 249, 55, 0); }
        }

        @keyframes hank-slide-in {
            0% { transform: translateY(30px) scale(0.9); opacity: 0; }
            100% { transform: translateY(0) scale(1); opacity: 1; }
        }

        .hank-support-container {
            position: fixed;
            bottom: 24px;
            right: 24px;
            z-index: 9999;
            font-family: 'Geist Mono', monospace, sans-serif;
        }

        .hank-support-button {
            width: 65px;
            height: 65px;
            border-radius: 50%;
            background-color: ${CONFIG.primaryColor};
            box-shadow: 0 4px 15px rgba(0,0,0,0.2);
            cursor: pointer;
            display: flex;
            align-items: center;
            justify-content: center;
            transition: all 0.4s cubic-bezier(0.175, 0.885, 0.32, 1.275);
            border: 2px solid ${CONFIG.accentColor};
            padding: 10px;
            box-sizing: border-box;
            animation: hank-pop-in 0.6s cubic-bezier(0.175, 0.885, 0.32, 1.275) forwards, 
                       hank-pulse 2s infinite;
        }

        .hank-support-button:hover {
            transform: scale(1.1) rotate(5deg);
            box-shadow: 0 8px 25px rgba(0,0,0,0.3);
            background-color: #111;
        }

        .hank-support-button img {
            width: 100%;
            height: 100%;
            object-fit: contain;
            transition: all 0.3s ease;
        }

        .hank-support-button .hank-close-icon {
            display: none;
            color: black;
            font-size: 28px;
            font-weight: bold;
            line-height: 1;
        }

        .hank-support-button.is-active img {
            display: none;
        }

        .hank-support-button.is-active .hank-close-icon {
            display: block;
        }

        .hank-support-button.is-active {
            transform: rotate(90deg) scale(0.9);
            background-color: ${CONFIG.accentColor};
            border-color: ${CONFIG.primaryColor};
        }

        .hank-chat-window {
            position: absolute;
            bottom: 85px;
            right: 0;
            width: 420px;
            height: 650px;
            background: #fff;
            border-radius: 20px;
            box-shadow: 0 20px 50px rgba(0,0,0,0.25);
            display: none;
            flex-direction: column;
            overflow: hidden;
            transform-origin: bottom right;
            border: 1px solid rgba(0,0,0,0.08);
            z-index: 10000;
        }

        .hank-chat-window.is-open {
            display: flex;
            animation: hank-slide-in 0.4s cubic-bezier(0.175, 0.885, 0.32, 1.275) forwards;
        }

        .hank-chat-header {
            padding: 20px;
            background: ${CONFIG.primaryColor};
            color: #fff;
            display: flex;
            align-items: center;
            justify-content: space-between;
            border-bottom: 2px solid ${CONFIG.accentColor};
        }

        .hank-chat-header-title {
            font-weight: 700;
            font-size: 17px;
            display: flex;
            align-items: center;
            gap: 12px;
            letter-spacing: -0.02em;
        }

        .hank-chat-header-close {
            background: rgba(255,255,255,0.1);
            border: none;
            color: #fff;
            width: 32px;
            height: 32px;
            border-radius: 50%;
            display: flex;
            align-items: center;
            justify-content: center;
            cursor: pointer;
            transition: all 0.2s;
            font-size: 20px;
        }

        .hank-chat-header-close:hover {
            background: ${CONFIG.accentColor};
            color: ${CONFIG.primaryColor};
            transform: rotate(90deg);
        }

        .hank-chat-iframe {
            flex: 1;
            border: none;
            width: 100%;
            height: 100%;
            background: #f9f9f9;
        }

        @media (max-width: 480px) {
            .hank-chat-window {
                width: calc(100vw - 32px);
                height: calc(100vh - 120px);
                bottom: 85px;
                right: -4px;
                border-radius: 15px;
            }
            .hank-support-container {
                bottom: 16px;
                right: 16px;
            }
        }
    `;
    document.head.appendChild(style);

    // Create Container
    const container = document.createElement('div');
    container.className = 'hank-support-container';

    // Create Chat Window
    const chatWindow = document.createElement('div');
    chatWindow.className = 'hank-chat-window';
    chatWindow.innerHTML = `
        <div class="hank-chat-header">
            <div class="hank-chat-header-title">
                <img src="${CONFIG.headerLogo}" style="height: 24px; width: auto; object-fit: contain; display: block;">
                HANK AI 
            </div>
            <button class="hank-chat-header-close">&times;</button>
        </div>
        <iframe class="hank-chat-iframe" src="${CONFIG.chatUrl}"></iframe>
    `;

    // Create Button
    const button = document.createElement('div');
    button.className = 'hank-support-button';
    button.style.display = 'none'; // Hide initially for animation
    button.innerHTML = `
        <img src="${CONFIG.buttonIcon}" alt="Support" id="hank-btn-icon">
        <span class="hank-close-icon">&times;</span>
    `;

    container.appendChild(chatWindow);
    container.appendChild(button);
    document.body.appendChild(container);

    // Entrance Animation Delay
    setTimeout(() => {
        button.style.display = 'flex';
    }, 100);

    // Events
    const closeBtn = chatWindow.querySelector('.hank-chat-header-close');
    
    function toggleChat() {
        const isOpen = chatWindow.classList.toggle('is-open');
        button.classList.toggle('is-active');
        
        if (isOpen) {
            button.style.animation = 'none'; // Stop pulsing when open
        } else {
            button.style.animation = 'hank-pulse 2s infinite';
        }
    }

    button.addEventListener('click', toggleChat);
    closeBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        toggleChat();
    });

    // Close on escape
    window.addEventListener('keydown', (e) => {
        if (e.key === 'Escape' && chatWindow.classList.contains('is-open')) {
            toggleChat();
        }
    });
})();
