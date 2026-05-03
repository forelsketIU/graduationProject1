// ==========================================
// 数据大屏总览专属脚本 (dashboard.js) - 智能联动与沉浸式交互升级版
// ==========================================

let miniCategoryChart, miniFunnelChart, miniRadarChart;

// 1. 全局品类名称中英映射表
const categoryMap = {
    'Fashion': '服饰',
    'Electronics': '电子产品',
    'Furniture': '家居',
    'Groceries': '生鲜',
    'Sports': '运动用品',
    'Kitchen': '厨具'
};
// 💡新增：反向映射表，用于点击图表时将中文转回英文并同步给后台
const reverseCategoryMap = Object.fromEntries(Object.entries(categoryMap).map(([k, v]) => [v, k]));

// 💡新增：定制化加载动画配置 (完美适配毛玻璃和马卡龙风格)
const glassLoadingOption = {
    text: '多维数据聚合中...',
    color: '#8ec5fc', // 主题色
    textColor: '#5c6b7a',
    maskColor: 'rgba(255, 255, 255, 0.65)', // 半透明遮罩，透出底部卡片
    zlevel: 0
};

// 2. 初始化 ECharts 实例
document.addEventListener('DOMContentLoaded', () => {
    const categoryDom = document.getElementById('miniCategoryChart');
    const funnelDom = document.getElementById('miniFunnelChart');
    const radarDom = document.getElementById('miniRadarChart');

    if (categoryDom && funnelDom && radarDom) {
        miniCategoryChart = echarts.init(categoryDom);
        miniFunnelChart = echarts.init(funnelDom);
        miniRadarChart = echarts.init(radarDom);

        window.addEventListener('resize', () => { 
            miniCategoryChart.resize(); 
            miniFunnelChart.resize(); 
            miniRadarChart.resize(); 
        });

        // 💡核心交互：为饼图绑定点击事件，实现反向联动钻取
        miniCategoryChart.on('click', function (params) {
            // 获取原有的 HTML 筛选下拉框元素
            const categorySelect = document.getElementById('filter-category');
            if (categorySelect) {
                const englishVal = reverseCategoryMap[params.name] || params.name;
                
                // 逻辑判断：如果点击的是已经高亮的类别，则取消筛选（重置）；否则选中该类别
                if (categorySelect.value === englishVal) {
                    categorySelect.value = ""; 
                } else {
                    categorySelect.value = englishVal; 
                }
                
                // 触发全局更新（其他图表和表格将同步刷新）
                debouncedUpdate();
            }
        });

        updatePageData();
    }
});

// 3. 核心更新逻辑
async function updatePageData() {
    const filters = getFilters();

    // 💡发起请求前：开启优雅的加载动画，防止白屏或突变
    if(miniCategoryChart) miniCategoryChart.showLoading('default', glassLoadingOption);
    if(miniFunnelChart) miniFunnelChart.showLoading('default', glassLoadingOption);
    if(miniRadarChart) miniRadarChart.showLoading('default', glassLoadingOption);

    try {
        // ================= [ A. KPI 与 核心图表 ] =================
        const kpiRes = await fetchData('/api/kpi', filters);
        
        if (kpiRes && kpiRes.filtered) {
            const f = kpiRes.filtered;
            const d = kpiRes.diff; // 读取后端传来的差值数据

            // 辅助函数：生成带红绿箭头的动态 Delta 标签
            const renderDelta = (domId, diffVal, isPercent = false) => {
                const dom = document.getElementById(domId);
                if (!dom) return;
                // 如果差值极小，视为持平
                if (Math.abs(diffVal) < 0.001) {
                    dom.innerHTML = `<span class="text-muted"><i class="bi bi-dash"></i> 持平大盘</span>`;
                    return;
                }
                const isPositive = diffVal > 0;
                // 对于这些电商指标，上涨是好事(绿色)，下降是坏事(红色)
                const colorClass = isPositive ? 'text-success' : 'text-danger';
                const icon = isPositive ? 'bi-arrow-up' : 'bi-arrow-down';
                const displayVal = isPercent ? (Math.abs(diffVal) * 100).toFixed(1) + '%' : Math.abs(diffVal).toFixed(1);
                
                dom.innerHTML = `<span class="${colorClass} fw-bold"><i class="bi ${icon}"></i> ${displayVal}</span> <span class="text-muted" style="font-size:0.75rem;">vs大盘</span>`;
            };

            // 1. 总用户数 (无需比对大盘差值)
            document.getElementById('kpi-total').innerText = (f.total_users || 0).toLocaleString();
            
            // 2. 转化率 + 差值比对
            document.getElementById('kpi-rate').innerText = ((f.purchase_rate || 0) * 100).toFixed(1) + '%';
            renderDelta('kpi-rate-diff', d.purchase_rate, true);

            // 3. 满意度 + 差值比对
            document.getElementById('kpi-sat').innerText = (f.avg_satisfaction || 0).toFixed(1);
            renderDelta('kpi-sat-diff', d.avg_satisfaction, false);

            // 4. 停留时间 + 差值比对
            document.getElementById('kpi-time').innerText = f.avg_time ? f.avg_time.toFixed(1) : '-';
            renderDelta('kpi-time-diff', d.avg_time, false);

            // 5. 核心复购率 + 差值比对 [新增]
            document.getElementById('kpi-repurchase').innerText = ((f.repurchase_rate || 0) * 100).toFixed(1) + '%';
            renderDelta('kpi-repurchase-diff', d.repurchase_rate, true);

            // 6. 客均会话数 + 差值比对 [新增]
            document.getElementById('kpi-session').innerText = (f.avg_session || 0).toFixed(1);
            renderDelta('kpi-session-diff', d.avg_session, false);

            // [图表 1：热销品类饼图 - 富文本与中心KPI增强版]
            if (kpiRes.category_data && kpiRes.category_data.length > 0) {
                const themeColors = ['#a1c4fd', '#8ec5fc', '#e0c3fc', '#fcb69f', '#84fab0', '#96e6a1'];
                const currentFilterVal = document.getElementById('filter-category')?.value;

                // 💡 新增：动态计算当前筛选条件下的总计件数，用于中心呈现
                const totalValue = kpiRes.category_data.reduce((sum, item) => sum + item.value, 0);

                miniCategoryChart.setOption({
                    // 💡 增强 1：使用数组配置多个 title，将辅助标题嵌入圆环中心
                    title: [
                        { 
                            text: '热销品类结构分布 (点击联动)', 
                            textStyle: { color: '#2c3e50', fontSize: 13, fontWeight: 'bold' }, left: 'center', top: '2%' 
                        },
                        {
                            text: '总计分布',
                            subtext: totalValue.toLocaleString(),
                            left: '49%',
                            top: '52%', // 与下方的饼图 center Y 轴保持视觉平衡
                            textAlign: 'center',
                            textBaseline: 'middle',
                            textStyle: { fontSize: 10, color: '#888' },
                            subtextStyle: { fontSize: 16, color: '#2c3e50', fontWeight: 'bold' }
                        }
                    ],
                    tooltip: { trigger: 'item', formatter: '{b}: {c} ({d}%)' },
                    legend: { show: false }, 
                    series: [{
                        name: '品类分布', 
                        type: 'pie', 
                        // 💡 增强 2：微调内外半径，为中心的 KPI 留出呼吸感空间
                        radius: ['35%', '50%'], 
                        center: ['50%', '55%'], 
                        avoidLabelOverlap: true,
                        itemStyle: { borderRadius: 8, borderColor: '#fff', borderWidth: 2, shadowBlur: 10, shadowColor: 'rgba(0,0,0,0.05)' },
                        
                        // 💡 增强 3：引入 Rich 富文本标签引擎，实现层次分明的工业级排版
                        label: { 
                            show: true, 
                            position: 'outside', 
                            formatter: '{name|{b}}\n{hr|}\n{percent|{d}%}  {value|{c}件}', 
                            rich: {
                                name: { color: '#5c6b7a', fontSize: 11, fontWeight: 'bold', padding: [4, 0] },
                                hr: { borderColor: '#e0e6ed', width: '100%', borderWidth: 0.5, height: 0 },
                                percent: { color: '#667eea', fontSize: 13, fontWeight: 'bold', padding: [4, 4, 0, 0] },
                                value: { color: '#888', fontSize: 10, padding: [4, 0, 0, 0] }
                            }
                        },
                        labelLine: { show: true, length: 5, length2: 15, smooth: true, lineStyle: { color: '#cbd5e0' } },
                        
                        data: kpiRes.category_data.map((item, idx) => {
                            const zhName = categoryMap[item.name] || item.name;
                            const isSelected = currentFilterVal === item.name;
                            const isDimmed = currentFilterVal !== "" && !isSelected;

                            return { 
                                name: zhName, 
                                value: item.value, 
                                itemStyle: { 
                                    color: themeColors[idx % themeColors.length],
                                    opacity: isDimmed ? 0.25 : 1 
                                },
                                label: { show: !isDimmed },     
                                labelLine: { show: !isDimmed } 
                            };
                        })
                    }]
                });
            } else { miniCategoryChart.clear(); }

            // [图表 2：业务转化速览漏斗图 - 纯色沉浸式与步进分析增强版]
            if (kpiRes.funnel_data && kpiRes.funnel_data.length > 0) {
                const maxVal = kpiRes.funnel_data[0].value; 
                // 恢复为马卡龙纯色系
                const funnelColors = ['#a1c4fd', '#8ec5fc', '#e0c3fc', '#fcb69f'];
                
                // 💡 进阶逻辑：动态计算“层级步进转化率”与“整体转化率”
                const enhancedFunnelData = kpiRes.funnel_data.map((item, index, arr) => {
                    const prevValue = index === 0 ? item.value : arr[index - 1].value;
                    const stepRate = prevValue > 0 ? ((item.value / prevValue) * 100).toFixed(1) : 0;
                    const totalRate = maxVal > 0 ? ((item.value / maxVal) * 100).toFixed(1) : 0;
                    return { ...item, stepRate, totalRate };
                });

                miniFunnelChart.setOption({
                    title: { text: '核心业务漏斗与流失剖析', textStyle: { color: '#2c3e50', fontSize: 13, fontWeight: 'bold' }, left: 'center', top: '2%' },
                    tooltip: { 
                        trigger: 'item', backgroundColor: 'rgba(255, 255, 255, 0.95)', borderColor: '#e0e6ed', textStyle: { color: '#2c3e50' },
                        formatter: function(p) {
                            const d = p.data;
                            // 纯色模式下直接获取色块颜色用于高亮
                            const titleColor = p.color; 
                            return `<div style="font-weight:bold; border-bottom: 1px solid #eee; padding-bottom: 5px; margin-bottom: 5px; color: ${titleColor};">
                                        <i class="bi bi-filter-circle-fill me-1"></i>${d.name}
                                    </div>
                                    <span style="color:#888">当前阶段留存:</span> <span style="font-weight:bold;">${d.value.toLocaleString()}</span> 人<br/>
                                    <span style="color:#888">相对初始转化:</span> <span style="font-weight:bold; color:#667eea">${d.totalRate}%</span><br/>
                                    <span style="color:#888">上级环节流失:</span> <span style="font-weight:bold; color:#e74c3c">${(100 - d.stepRate).toFixed(1)}%</span>`;
                        }
                    },
                    series: [{
                        type: 'funnel', 
                        // 恢复第一次优化时的经典布局
                        left: '5%', right: '35%', top: '15%', bottom: '10%', 
                        width: '60%', minSize: '8%', maxSize: '100%', sort: 'descending', gap: 4, 
                        
                        label: { 
                            show: true, 
                            position: 'right', 
                            formatter: function(params) {
                                return `{name|${params.name}}\n{value|${params.value.toLocaleString()} 人}  {badge|总体转化 ${params.data.totalRate}%}`;
                            },
                            rich: {
                                name: { color: '#5c6b7a', fontWeight: 'bold', fontSize: 11, padding: [0, 0, 4, 0] },
                                value: { color: '#2c3e50', fontSize: 12, fontWeight: 'bold' },
                                badge: { color: '#667eea', fontSize: 10, backgroundColor: 'rgba(102,126,234,0.1)', padding: [2, 5], borderRadius: 4 }
                            }
                        },
                        labelLine: { show: true, length: 20, lineStyle: { width: 1, type: 'dashed', color: '#cbd5e0' } },
                        itemStyle: { borderColor: '#fff', borderWidth: 2, shadowBlur: 15, shadowColor: 'rgba(0,0,0,0.05)' },
                        
                        // 注入纯色数据
                        data: enhancedFunnelData.map((item, idx) => {
                            return { 
                                ...item, 
                                itemStyle: { color: funnelColors[idx % funnelColors.length] } 
                            };
                        })
                    }]
                });
            } else { miniFunnelChart.clear(); }
        }

        // ================= [ B. 人群画像雷达图 - 圆形科技增强版 ] =================
        const radarRes = await fetchData('/api/user_radar', filters);
        if (radarRes && radarRes.segments && radarRes.segments.length > 0) {
            const segMap = { 'Regular': '普通用户', 'Premium': '优质用户', 'VIP': '核心会员' };
            const radarColors = ['#8ec5fc', '#fcb69f', '#96e6a1']; 
            
            miniRadarChart.setOption({
                title: { text: '核心用户特征画像', textStyle: { color: '#2c3e50', fontSize: 14, fontWeight: 'bold' }, left: 'center', top: '2%' },
                
                // 💡 优化 1：重构提示框 (Tooltip)，让各种不同单位的数据（金额、%、年龄）清晰可读
                // 💡 优化：重构提示框 (Tooltip)，加入 Math.round() 取整与清晰的表格排版
                tooltip: { 
                    trigger: 'item',
                    backgroundColor: 'rgba(255, 255, 255, 0.95)',
                    borderColor: '#e0e6ed',
                    textStyle: { color: '#2c3e50' },
                    formatter: function(p) {
                        const vals = p.value;
                        return `<div style="font-weight:bold; border-bottom: 1px solid #eee; padding-bottom: 5px; margin-bottom: 5px; color: ${p.color};">
                                    <i class="bi bi-person-badge-fill me-1"></i>${p.name}
                                </div>
                                <table style="font-size:12px; color:#5c6b7a;">
                                    <tr>
                                        <td style="padding-right:15px;">平均年龄:</td>
                                        <td style="text-align:right; font-weight:bold; color:#2c3e50;">${vals[0].toFixed(1)} 岁</td>
                                    </tr>
                                    <tr>
                                        <td>平均收入:</td>
                                        <td style="text-align:right; font-weight:bold; color:#2c3e50;">$${Math.round(vals[1]).toLocaleString()}</td>
                                    </tr>
                                    <tr>
                                        <td>满意度:</td>
                                        <td style="text-align:right; font-weight:bold; color:#2c3e50;">${vals[2].toFixed(1)} / 5.0</td>
                                    </tr>
                                    <tr>
                                        <td>转化率:</td>
                                        <td style="text-align:right; font-weight:bold; color:#2c3e50;">${(vals[3] * 100).toFixed(1)}%</td>
                                    </tr>
                                    <tr>
                                        <td>停留时长:</td>
                                        <td style="text-align:right; font-weight:bold; color:#2c3e50;">${vals[4].toFixed(1)} 分钟</td>
                                    </tr>
                                </table>`;
                    }
                }, 
                legend: { data: radarRes.segments.map(s => segMap[s] || s), bottom: '0%', icon: 'circle', itemWidth: 8, textStyle: { fontSize: 10, color: '#5c6b7a' } },
                radar: { 
                    // 💡 优化 2：将多边形改为圆形 (shape: 'circle')，更契合现代 BI 的拟态设计
                    shape: 'circle',
                    indicator: radarRes.indicators, 
                    radius: '55%', 
                    center: ['50%', '50%'], 
                    splitNumber: 4,
                    axisName: { color: '#5c6b7a', fontSize: 10, fontWeight: 'bold' },
                    // 优化背景网格颜色，更通透
                    splitArea: { areaStyle: { color: ['rgba(255,255,255,0.7)', 'rgba(240,245,250,0.3)'] } },
                    axisLine: { lineStyle: { color: 'rgba(203, 213, 224, 0.5)' } }, 
                    splitLine: { lineStyle: { color: 'rgba(203, 213, 224, 0.5)' } }
                },
                series: [{ 
                    type: 'radar', 
                    // 💡 优化 3：增大节点圆圈，并在悬浮时呈现高亮动画
                    symbol: 'circle', 
                    symbolSize: 6, 
                    itemStyle: { borderColor: '#fff', borderWidth: 1 },
                    emphasis: { lineStyle: { width: 4 }, itemStyle: { symbolSize: 10, shadowBlur: 10 } },
                    lineStyle: { width: 2 },
                    data: radarRes.data.map((item, i) => {
                        const baseColor = radarColors[i % 3];
                        return { 
                            value: [item.avg_age, item.avg_income, item.avg_satisfaction, item.purchase_rate, item.avg_time], 
                            name: segMap[item.CustomerSegment] || item.CustomerSegment, 
                            itemStyle: { color: baseColor }, lineStyle: { color: baseColor },
                            areaStyle: { color: new echarts.graphic.LinearGradient(0, 0, 0, 1, [{ offset: 0, color: baseColor }, { offset: 1, color: 'rgba(255,255,255,0.1)' }]), opacity: 0.5 } 
                        };
                    }) 
                }]
            });
        } else { miniRadarChart.clear(); }

        // ================= [ C. 底层数据明细快照 - 模块化网格版 ] =================
        const snapshotData = await fetchData('/api/data_snapshot', filters);
        const tbody = document.getElementById('snapshot-table-body');

        if (tbody && snapshotData) {
            tbody.innerHTML = '';
            
            // 1. 定义全量映射字典
            const mapping = {
                seg: { 'Regular': '普通用户', 'Premium': '优质用户', 'VIP': '核心会员' },
                reg: { 'North': '北部', 'South': '南部', 'East': '东部', 'West': '西部' },
                dev: { 'Mobile': '移动端', 'Desktop': '桌面端', 'Tablet': '平板端' },
                src: { 'Organic': '搜索流量', 'Paid Ads': '付费广告', 'Referral': '外链引流', 'Social Media': '社媒营销', 'Email': '邮件营销' },
                cat: { 'Fashion': '服饰', 'Electronics': '数码', 'Furniture': '家居', 'Groceries': '生鲜', 'Sports': '运动', 'Kitchen': '厨具' }
            };

            snapshotData.forEach(row => {
                const tr = document.createElement('tr');
                
                // --- 数据预处理 (四舍五入取整，降低认知负荷) ---
                const age = Math.round(row.Age || 0);
                const income = Math.round(row.AnnualIncome || 0).toLocaleString();
                const time = Math.round(row.TimeSpentOnWebsite || 0);
                const sessions = Math.round(row.SessionCount || 0);
                const discounts = Math.round(row.DiscountsAvailed || 0);
                const satisfaction = row.CustomerSatisfaction || 0;
                const isPurchased = Number(row.PurchaseStatus) === 1;

                // --- 核心：模块化内容构建 ---
                tr.innerHTML = `
                    <td>
                        <div class="fw-bold text-dark">${row.Gender === 'Female' ? '👩' : '👨'} ${age} 岁</div>
                        <div class="small text-primary">${mapping.seg[row.CustomerSegment] || '未知分群'}</div>
                    </td>

                    <td>
                        <div class="small"><i class="bi bi-geo-alt me-1"></i>${mapping.reg[row.Region] || '未知区域'}</div>
                        <div class="text-muted" style="font-size:0.75rem;">${mapping.dev[row.PreferredDevice]} · ${mapping.src[row.ReferralSource]}</div>
                    </td>

                    <td>
                        <div class="small text-dark"><i class="bi bi-clock-history me-1"></i>沉浸 ${time} 分钟</div>
                        <div class="text-muted" style="font-size:0.75rem;">活跃 ${sessions} 次 / 累计下单 ${row.NumberOfPurchases} 次</div>
                    </td>

                    <td>
                        <div class="fw-bold text-dark">$${income}</div>
                        <div class="text-muted" style="font-size:0.75rem;">偏好：${mapping.cat[row.ProductCategory]} / 优惠券：${discounts}张</div>
                    </td>

                    <td>
                        <div class="progress" style="height: 6px; width: 80px; background-color: #eee;">
                            <div class="progress-bar bg-info" role="progressbar" style="width: ${satisfaction * 20}%"></div>
                        </div>
                        <div class="text-muted mt-1" style="font-size:0.7rem;">评分: ${satisfaction.toFixed(1)} / 5.0</div>
                    </td>

                    <td>
                        ${isPurchased 
                            ? '<span class="badge rounded-pill bg-success-subtle text-success border border-success-subtle"><i class="bi bi-check-circle-fill me-1"></i>已完成转化</span>' 
                            : '<span class="badge rounded-pill bg-light text-muted border"><i class="bi bi-hourglass-split me-1"></i>高潜浏览中</span>'}
                    </td>
                `;
                tbody.appendChild(tr);
            });
        }

    } catch (e) {
        console.error("大屏渲染发生异常:", e);
    } finally {
        // 💡无论成功还是报错，最后统一关闭所有加载遮罩
        if(miniCategoryChart) miniCategoryChart.hideLoading();
        if(miniFunnelChart) miniFunnelChart.hideLoading();
        if(miniRadarChart) miniRadarChart.hideLoading();
    }
}

// 4. 将防抖更新函数挂载到全局
window.debouncedUpdate = debounce(updatePageData, 300);