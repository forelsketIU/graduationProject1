// ==========================================
// 全局公共脚本 (common.js) - 工业级解耦适配版
// 提供：请求防抖、标准化 Fetch、筛选器读取、CSV 导出
// ==========================================

/**
 * 💡 1. 防抖函数 (Debounce)
 * 作用：优化性能，防止用户频繁切换筛选导致后端压力过大。
 */
function debounce(func, wait) {
    let timeout;
    return function (...args) {
        clearTimeout(timeout);
        timeout = setTimeout(() => {
            func.apply(this, args);
        }, wait);
    };
}

/**
 * 2. 安全读取全局筛选器参数
 * 作用：兼容多页面结构，自动识别页面存在的筛选下拉框。
 */
function getFilters() {
    const gender = document.getElementById('filter-gender');
    const region = document.getElementById('filter-region');
    const ageGroup = document.getElementById('filter-age');
    const category = document.getElementById('filter-category');

    return {
        gender: gender ? gender.value : "",
        region: region ? region.value : "",
        age_group: ageGroup ? ageGroup.value : "",
        category: category ? category.value : ""
    };
}

/**
 * 3. 通用数据请求函数 (标准化适配版)
 * 核心改动：增加了对 { code, msg, data } 结构的解包处理
 */
async function fetchData(url, payload) {
    try {
        const response = await fetch(url, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload)
        });

        // 处理 HTTP 错误（如 401 鉴权失败或 500 崩溃）
        if (!response.ok) {
            if (response.status === 401) {
                alert("登录过期，请重新登录");
                window.location.href = '/login';
            }
            throw new Error(`HTTP error! status: ${response.status}`);
        }

        const result = await response.json();

        // 💡 适配标准化响应协议
        if (result.code === 200) {
            // 只有成功时才返回 data 给具体的业务逻辑 (如渲染图表)
            return result.data; 
        } else {
            console.error(`业务请求失败 [${result.code}]: ${result.msg}`);
            // 可以在此处添加 UI 提示，如：showNotification(result.msg);
            return null;
        }

    } catch (error) {
        console.error(`请求接口 ${url} 失败:`, error);
        return null; // 返回 null 防止前端渲染脚本报错
    }
}

/**
 * 4. 导出当前筛选条件下的 CSV 数据
 * 作用：配合后端 Response 对象实现流式下载
 */
async function downloadCSV() {
    const filters = getFilters();
    try {
        const response = await fetch('/api/export_csv', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(filters)
        });

        if (response.ok) {
            const blob = await response.blob();
            const url = window.URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = '电商用户行为多维分析数据.csv';
            document.body.appendChild(a);
            a.click();
            a.remove();
            window.URL.revokeObjectURL(url);
        } else {
            // 尝试读取错误信息
            const errJson = await response.json();
            alert(`导出失败: ${errJson.msg || '未知错误'}`);
        }
    } catch (error) {
        console.error('导出出错:', error);
        alert('网络异常，请稍后再试。');
    }
}