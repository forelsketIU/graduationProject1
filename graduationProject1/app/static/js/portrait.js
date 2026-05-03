// ==========================================
// 用户画像与分群专属脚本 (portrait.js) - 算法高阶视效版
// 核心升级：雷达图单体聚焦沉浸、PCA散点质心标定与微观缩放
// ==========================================

const radarChart = echarts.init(document.getElementById('radarChart'));
const scatterChart = echarts.init(document.getElementById('scatterChart'));

window.addEventListener('resize', () => { 
    radarChart.resize(); 
    scatterChart.resize(); 
});

async function updatePageData() {
    const filters = getFilters();
    const loadingCfg = { text: '算法模型解析中...', color: '#8ec5fc', maskColor: 'rgba(255, 255, 255, 0.7)' };
    radarChart.showLoading('default', loadingCfg);
    scatterChart.showLoading('default', loadingCfg);

    try {
        // ================= [ F3.1 画像雷达图 (聚焦优化版) ] =================
        const radarData = await fetchData('/api/user_radar', filters);
        if(radarData && radarData.segments && radarData.segments.length > 0) {
            const segMap = { 'Regular': '普通用户', 'Premium': '优质用户', 'VIP': '核心会员' };
            const radarColors = ['#8ec5fc', '#fcb69f', '#96e6a1']; 
            
            radarChart.setOption({
                title: { text: '多维业务标签空间映射', left: 'center', top: '2%', textStyle: { color: '#2c3e50', fontSize: 16, fontWeight: 'bold' } },
                // 💡 优化：全面四舍五入与精度控制
                tooltip: { 
                    trigger: 'item',
                    backgroundColor: 'rgba(255, 255, 255, 0.95)',
                    padding: 10,
                    formatter: p => {
                        return `<div style="font-weight:bold; color:${p.color}; border-bottom:1px solid #eee; padding-bottom:5px; margin-bottom:5px;">
                                    ${p.name} 画像指纹
                                </div>
                                
                                年龄: ${Math.round(p.value[0])} 岁<br/>
                                
                                收入: $${Math.round(p.value[1]).toLocaleString()}<br/>
                                
                                满意度: ${Number(p.value[2]).toFixed(1)} 分<br/>
                                
                                购买转化率: ${(p.value[3] * 100).toFixed(1)}%<br/>
                                
                                活跃时长: ${Math.round(p.value[4])} 分钟`;
                    }
                }, 
                legend: { data: radarData.segments.map(s => segMap[s] || s), bottom: '0%', icon: 'circle' },
                radar: { 
                    indicator: radarData.indicators, 
                    radius: '55%', 
                    center: ['50%', '50%'],
                    splitNumber: 4,
                    axisName: { color: '#5c6b7a', fontWeight: 'bold' },
                    splitArea: { areaStyle: { color: ['rgba(250,250,250,0.8)', 'rgba(240,245,250,0.5)'] } },
                    axisLine: { lineStyle: { color: '#e0e6ed' } },
                    splitLine: { lineStyle: { color: '#e0e6ed' } }
                },
                series: [{ 
                    type: 'radar', 
                    symbol: 'circle', symbolSize: 6, lineStyle: { width: 2 },
                    // 💡 优化 2：开启沉浸式单体聚焦，鼠标悬浮时虚化其他图层
                    emphasis: { lineStyle: { width: 4 }, focus: 'series' },
                    data: radarData.data.map((item, i) => {
                        const baseColor = radarColors[i % 3];
                        return { 
                            value: [item.avg_age, item.avg_income, item.avg_satisfaction, item.purchase_rate, item.avg_time], 
                            name: segMap[item.CustomerSegment] || item.CustomerSegment, 
                            itemStyle: { color: baseColor },
                            areaStyle: { 
                                color: new echarts.graphic.RadialGradient(0.5, 0.5, 1, [
                                    { offset: 0, color: 'rgba(255,255,255,0)' }, 
                                    { offset: 1, color: baseColor }
                                ]),
                                opacity: 0.3 
                            } 
                        };
                    }) 
                }]
            });
        } else { radarChart.clear(); }

        // ================= [ F3.2 PCA 聚类散点图 (极致清爽防重叠版) ] =================
        const scatterData = await fetchData('/api/cluster_scatter', filters);
        if(scatterData && scatterData.length > 0) {
            const clusterColors = ['#8ec5fc', '#fcb69f', '#96e6a1', '#e0c3fc', '#fbd2b9'];
            const clusterMap = { '群体 1': '高潜新锐', '群体 2': '价值基石', '群体 3': '沉寂预警', '群体 4': '羊毛党', '群体 5': '忠诚 VIP' };

            scatterChart.setOption({
                title: { 
                    text: 'PCA 特征空间聚类分布 (密度感知版)', 
                    left: 'center', top: '2%', 
                    subtext: '💡 提示：滚轮放大查看重叠细节，点击下方图例隔离群体',
                    textStyle: { color: '#2c3e50', fontSize: 16, fontWeight: 'bold' } 
                },
                grid: { top: '15%', bottom: '20%', left: '8%', right: '8%', containLabel: true },
                tooltip: { 
                    trigger: 'item',
                    backgroundColor: 'rgba(255, 255, 255, 0.98)',
                    borderColor: '#e0e6ed',
                    padding: [10, 15],
                    formatter: p => {
                        return `<div style="font-weight:bold; color:${p.color}; border-bottom:1px solid #eee; padding-bottom:5px; margin-bottom:5px;">
                                    ${clusterMap[p.seriesName] || p.seriesName}
                                </div>
                                PC1 维度: ${p.data[0].toFixed(3)}<br/>
                                PC2 维度: ${p.data[1].toFixed(3)}<br/>
                                <div style="margin-top:5px; font-size:11px; color:#999;">该点代表一个真实用户行为投影</div>`;
                    }
                },
                legend: { bottom: '2%', icon: 'circle', selectedMode: 'multiple', textStyle: { color: '#5c6b7a' } },
                dataZoom: [
                    { type: 'inside', xAxisIndex: 0, yAxisIndex: 0 },
                    { type: 'slider', xAxisIndex: 0, bottom: '10%', height: 8, handleSize: '80%', borderColor: 'transparent' }
                ],
                xAxis: { 
                    type: 'value', name: 'PC1 (主成分1)', scale: true, 
                    splitLine: { lineStyle: { type: 'dashed', color: '#f0f4f8' } },
                    axisLabel: { color: '#999' }
                },
                yAxis: { 
                    type: 'value', name: 'PC2 (主成分2)', scale: true, 
                    splitLine: { lineStyle: { type: 'dashed', color: '#f0f4f8' } },
                    axisLabel: { color: '#999' }
                },
                series: scatterData.map((cluster, i) => ({ 
                    name: clusterMap[cluster.name] || cluster.name, 
                    type: 'scatter', 
                    data: cluster.data, 
                    // 💡 优化核心：大幅缩小点径，增加透明度层级
                    symbolSize: 6, 
                    itemStyle: { 
                        color: clusterColors[i % clusterColors.length], 
                        opacity: 0.45,  // 极低透明度，让重叠区产生“深度”
                        borderColor: '#fff', 
                        borderWidth: 0.5 
                    },
                    // 💡 悬浮交互：增强对比度，让选中的点瞬间“跳”出来
                    emphasis: { 
                        scale: true,
                        itemStyle: { opacity: 1, borderWidth: 2, shadowBlur: 10, shadowColor: 'rgba(0,0,0,0.2)' } 
                    },
                    markPoint: {
                        symbol: 'diamond',
                        symbolSize: 15,
                        itemStyle: { color: clusterColors[i % clusterColors.length], shadowBlur: 5 },
                        label: { show: false },
                        data: [{ type: 'average', name: '中心' }]
                    }
                }))
            });
        }
        // ================= [ F3.3 商业洞察总结卡片渲染 ] =================
        // 当散点图数据加载成功时，同步渲染下方策略卡片
        if (scatterData && scatterData.length > 0) {
            const container = document.getElementById('insightCardsContainer');
            container.innerHTML = ''; // 清空旧数据
            
            // 预定义的商业标签与策略智库 (映射 PCA 的 5 个群体)
            const insightLib = {
                '群体 1': { name: '高潜新锐', icon: 'bi-rocket-takeoff', color: 'text-primary', bg: 'rgba(13,110,253,0.1)', desc: '活跃度高但客单价较低的年轻群体，具有极大成长空间。', strategy: '推送组合优惠套装，引导跨品类购买，培养平台依赖感以提升客单价。' },
                '群体 2': { name: '价值基石', icon: 'bi-gem', color: 'text-success', bg: 'rgba(25,135,84,0.1)', desc: '购买频次与金额稳定，是贡献平台日常现金流的中坚力量。', strategy: '提供专属客服与日常积分奖励，维持当前的高满意度与留存率。' },
                '群体 3': { name: '沉寂预警', icon: 'bi-alarm', color: 'text-warning', bg: 'rgba(255,193,7,0.1)', desc: '曾经活跃，但近期访问和购买频率骤降，流失风险极高。', strategy: '立即触发流失挽回机制，发送带有大额限时优惠券的召回邮件或短信。' },
                '群体 4': { name: '羊毛党', icon: 'bi-scissors', color: 'text-secondary', bg: 'rgba(108,117,125,0.1)', desc: '对折扣极度敏感，日常零互动，仅在大促或发券期进行购买。', strategy: '严格控制营销成本，将其作为清理尾货库存或大促冲量时的目标客群。' },
                '群体 5': { name: '忠诚 VIP', icon: 'bi-crown', color: 'text-danger', bg: 'rgba(220,53,69,0.1)', desc: '品牌极度认同者，价格敏感度极低，单次购买金额巨大。', strategy: '邀请参与新品内测，提供定制化增值服务，鼓励进行社群口碑裂变。' }
            };

            // 遍历图表中的群体，生成对应的卡片
            scatterData.forEach(cluster => {
                const info = insightLib[cluster.name] || { name: cluster.name, icon: 'bi-person', color: 'text-dark', bg: '#f8f9fa', desc: '常规用户群体，特征分布较为平均。', strategy: '保持常规的标准化服务与通用营销触达。' };
                
                const cardHTML = `
                <div class="col">
                    <div class="card h-100 border-0 shadow-sm" style="border-radius: 12px; background: linear-gradient(145deg, #ffffff, #f8f9fa); transition: transform 0.3s ease;">
                        <div class="card-body p-3">
                            <div class="d-flex align-items-center mb-3">
                                <div class="rounded-circle d-flex align-items-center justify-content-center me-2 ${info.color}" style="width: 36px; height: 36px; background-color: ${info.bg};">
                                    <i class="bi ${info.icon} fs-5"></i>
                                </div>
                                <h6 class="card-title fw-bold mb-0">${info.name}</h6>
                            </div>
                            <p class="card-text text-muted mb-3" style="font-size: 0.8rem; min-height: 48px; line-height: 1.5;">${info.desc}</p>
                            <div class="p-2 rounded" style="background-color: #f1f4f8; border-left: 3px solid ${info.bg.replace('0.1)', '1)')};">
                                <span class="badge bg-dark mb-1" style="font-size: 0.7rem;">执行策略</span>
                                <p class="mb-0 text-dark" style="font-size: 0.75rem; line-height: 1.4;">${info.strategy}</p>
                            </div>
                        </div>
                    </div>
                </div>`;
                container.insertAdjacentHTML('beforeend', cardHTML);
            });
        }
    } finally {
        radarChart.hideLoading();
        scatterChart.hideLoading();
    }
}
window.debouncedUpdate = debounce(updatePageData, 300);
document.addEventListener('DOMContentLoaded', updatePageData);