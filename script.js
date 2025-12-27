// ============================================
// Supabase 配置区域（请在此配置您的 Supabase 信息）
// ============================================
const SUPABASE_URL = 'https://mhcsffaxcagmioptdwof.supabase.co'; // 请填写您的 Supabase Project URL
const SUPABASE_ANON_KEY = 'sb_publishable_On9bpN8JUD8WIIn2ZQ4EAg_lLuQM5X2'; // 请填写您的 Supabase Publishable Key

// 初始化 Supabase 客户端
let supabaseClient = null;
if (SUPABASE_URL && SUPABASE_ANON_KEY && typeof supabase !== 'undefined') {
    supabaseClient = supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
}

// ============================================
// API 调用接口（智谱 API）
// ============================================
async function callChatAPI(apiUrl, apiKey, modelName, messages) {
    try {
        const response = await fetch(apiUrl, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${apiKey}`
            },
            body: JSON.stringify({
                model: modelName,
                messages: messages
            })
        });

        // 解析响应体（无论成功或失败都需要解析）
        const data = await response.json();

        if (!response.ok) {
            // 尝试从响应中提取错误信息
            const errorMessage = data.error?.message || data.message || `API 调用失败: ${response.status} ${response.statusText}`;
            throw new Error(errorMessage);
        }

        // 解析智谱 API 响应格式：data.choices[0].message.content
        if (data.choices && data.choices.length > 0 && data.choices[0].message) {
            return data.choices[0].message.content;
        }

        // 后备解析逻辑（如果响应格式不符合预期）
        if (data.message) {
            return data.message;
        }

        if (data.content) {
            return data.content;
        }

        throw new Error('无法解析 API 响应格式');
    } catch (error) {
        console.error('API 调用错误:', error);
        // 如果错误已经有消息，直接抛出；否则包装错误
        if (error.message) {
            throw error;
        }
        throw new Error('API 调用失败: ' + error.toString());
    }
}

// ============================================
// 应用状态管理
// ============================================
let apiConfig = {
    apiUrl: '',
    apiKey: '',
    modelName: ''
};

let conversationHistory = [];

// ============================================
// DOM 元素
// ============================================
const chatContainer = document.getElementById('chatContainer');
const settingsPanel = document.getElementById('settingsPanel');
const settingsBtn = document.getElementById('settingsBtn');
const saveConfigBtn = document.getElementById('saveConfigBtn');
const messageInput = document.getElementById('messageInput');
const sendBtn = document.getElementById('sendBtn');
const messagesArea = document.getElementById('messagesArea');
const apiUrlInput = document.getElementById('apiUrl');
const apiKeyInput = document.getElementById('apiKey');
const modelNameInput = document.getElementById('modelName');

// ============================================
// 初始化应用
// ============================================
async function initApp() {
    // 从 Supabase 加载配置
    await loadConfig();
    
    // 如果配置不存在，显示设置面板
    if (!apiConfig.apiUrl || !apiConfig.apiKey || !apiConfig.modelName) {
        showSettingsPanel();
    } else {
        showChatContainer();
    }

    // 绑定事件
    bindEvents();
}

// ============================================
// Supabase 数据库操作
// ============================================
async function loadConfig() {
    if (!supabaseClient) {
        console.warn('Supabase 客户端未初始化，请配置 SUPABASE_URL 和 SUPABASE_ANON_KEY');
        return;
    }

    try {
        // 获取用户 ID（可以使用 Supabase Auth 获取，这里使用本地存储的 user_id）
        const userId = getUserId();
        
        const { data, error } = await supabaseClient
            .from('api_configs')
            .select('*')
            .eq('user_id', userId)
            .single();

        if (error && error.code !== 'PGRST116') { // PGRST116 表示没有找到记录
            console.error('加载配置错误:', error);
            return;
        }

        if (data) {
            apiConfig = {
                apiUrl: data.api_url || '',
                apiKey: data.api_key || '',
                modelName: data.model_name || ''
            };
        }
    } catch (error) {
        console.error('加载配置异常:', error);
    }
}

async function saveConfig() {
    if (!supabaseClient) {
        console.warn('Supabase 客户端未初始化，无法保存配置');
        alert('请先配置 Supabase 客户端');
        return false;
    }

    const apiUrl = apiUrlInput.value.trim();
    const apiKey = apiKeyInput.value.trim();
    const modelName = modelNameInput.value.trim();

    if (!apiUrl || !apiKey || !modelName) {
        alert('请填写所有配置项');
        return false;
    }

    try {
        const userId = getUserId();
        
        // 使用 upsert 插入或更新配置
        const { error } = await supabaseClient
            .from('api_configs')
            .upsert({
                user_id: userId,
                api_url: apiUrl,
                api_key: apiKey,
                model_name: modelName,
                updated_at: new Date().toISOString()
            }, {
                onConflict: 'user_id'
            });

        if (error) {
            console.error('保存配置错误:', error);
            alert('保存配置失败: ' + error.message);
            return false;
        }

        // 更新本地配置
        apiConfig = { apiUrl, apiKey, modelName };
        
        // 清空输入框
        apiUrlInput.value = '';
        apiKeyInput.value = '';
        modelNameInput.value = '';

        return true;
    } catch (error) {
        console.error('保存配置异常:', error);
        alert('保存配置失败: ' + error.message);
        return false;
    }
}

function getUserId() {
    // 从本地存储获取用户 ID，如果不存在则生成一个
    let userId = localStorage.getItem('chat_user_id');
    if (!userId) {
        userId = 'user_' + Date.now() + '_' + Math.random().toString(36).substr(2, 9);
        localStorage.setItem('chat_user_id', userId);
    }
    return userId;
}

// ============================================
// UI 控制
// ============================================
function showSettingsPanel() {
    chatContainer.classList.add('hidden');
    settingsPanel.classList.add('show');
}

function showChatContainer() {
    settingsPanel.classList.remove('show');
    chatContainer.classList.remove('hidden');
}

function addMessage(content, isUser) {
    const messageDiv = document.createElement('div');
    messageDiv.className = `message ${isUser ? 'user' : 'assistant'}`;
    
    const bubbleDiv = document.createElement('div');
    bubbleDiv.className = 'message-bubble';
    bubbleDiv.textContent = content;
    
    messageDiv.appendChild(bubbleDiv);
    messagesArea.appendChild(messageDiv);
    
    // 移除欢迎消息
    const welcomeMessage = messagesArea.querySelector('.welcome-message');
    if (welcomeMessage) {
        welcomeMessage.remove();
    }
    
    // 滚动到底部
    messagesArea.scrollTop = messagesArea.scrollHeight;
}

// ============================================
// 聊天功能
// ============================================
async function sendQuickMessage(message) {
    // 快捷标签发送消息，直接使用传入的消息
    await sendMessageInternal(message);
}

async function sendMessage() {
    const message = messageInput.value.trim();
    if (!message) return;
    await sendMessageInternal(message);
}

async function sendMessageInternal(message) {

    // 检查配置
    if (!apiConfig.apiUrl || !apiConfig.apiKey || !apiConfig.modelName) {
        alert('请先配置 API 信息');
        showSettingsPanel();
        return;
    }

    // 禁用输入
    messageInput.disabled = true;
    sendBtn.disabled = true;

    // 添加用户消息
    addMessage(message, true);
    
    // 清空输入框（如果是从输入框发送的）
    const currentInput = messageInput.value.trim();
    if (currentInput === message) {
        messageInput.value = '';
    }

    // 添加到历史记录
    conversationHistory.push({
        role: 'user',
        content: message
    });

    // 调用 API
    try {
        const response = await callChatAPI(
            apiConfig.apiUrl,
            apiConfig.apiKey,
            apiConfig.modelName,
            conversationHistory
        );

        // 添加助手回复
        addMessage(response, false);

        // 添加到历史记录
        conversationHistory.push({
            role: 'assistant',
            content: response
        });
    } catch (error) {
        addMessage('抱歉，发送消息时出错: ' + error.message, false);
        console.error('发送消息错误:', error);
    } finally {
        // 恢复输入
        messageInput.disabled = false;
        sendBtn.disabled = false;
        messageInput.focus();
    }
}

// ============================================
// 事件绑定
// ============================================
function bindEvents() {
    // 设置按钮
    settingsBtn.addEventListener('click', () => {
        if (settingsPanel.classList.contains('show')) {
            showChatContainer();
        } else {
            showSettingsPanel();
        }
    });

    // 保存配置按钮
    saveConfigBtn.addEventListener('click', async () => {
        const success = await saveConfig();
        if (success) {
            alert('配置保存成功！');
            showChatContainer();
        }
    });

    // 发送按钮
    sendBtn.addEventListener('click', sendMessage);

    // 输入框回车发送（Shift+Enter 换行）
    messageInput.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' && !e.shiftKey) {
            e.preventDefault();
            sendMessage();
        }
    });

    // 自动调整输入框高度
    messageInput.addEventListener('input', function() {
        this.style.height = 'auto';
        this.style.height = Math.min(this.scrollHeight, 150) + 'px';
    });

    // 快捷标签点击事件
    const quickTags = document.querySelectorAll('.quick-tag');
    quickTags.forEach(tag => {
        tag.addEventListener('click', () => {
            const question = tag.getAttribute('data-question');
            if (question) {
                sendQuickMessage(question);
            }
        });
    });
}

// ============================================
// 应用启动
// ============================================
document.addEventListener('DOMContentLoaded', () => {
    initApp();
});

