import os
import random
from flask import Blueprint, render_template, jsonify, request, session, redirect, url_for, Response

# 导入业务服务层和数据访问层
from .services import AnalyticsService
from .repository import DataRepository
from config import Config

main_bp = Blueprint('main', __name__)

# ================= 1. 响应标准化与异常处理 =================

def make_response(code=200, msg="success", data=None):
    """统一 API 返回格式"""
    return jsonify({
        "code": code,
        "msg": msg,
        "data": data
    })

@main_bp.app_errorhandler(404)
def handle_404(e):
    return make_response(code=404, msg="请求资源不存在"), 404

@main_bp.app_errorhandler(Exception)
def handle_global_exception(e):
    """全局异常拦截"""
    print(f"🔥 系统运行异常: {str(e)}")
    return make_response(code=500, msg=f"服务器繁忙: {str(e)}"), 500

# ================= 2. 系统启动与资源预加载 =================

def preload_resources():
    """仅预加载内存数据库"""
    try:
        DataRepository.load_all_data()
        print("✅ System: 内存数据预加载完成")
    except Exception as e:
        print(f"❌ System: 数据加载失败: {e}")

# 执行预加载
preload_resources()

# ================= 3. 鉴权与登录管理 =================

@main_bp.before_app_request
def check_login():
    """全局登录拦截器"""
    if request.endpoint in ['main.login', 'static'] or not request.endpoint:
        return None
    if not session.get('logged_in'):
        if request.path.startswith('/api/'):
            return make_response(code=401, msg="未授权，请先登录"), 401
        return redirect(url_for('main.login'))

@main_bp.route('/login', methods=['GET', 'POST'])
def login():
    error = None
    if request.method == 'POST':
        if request.form.get('username') == Config.ADMIN_USER and \
           request.form.get('password') == Config.ADMIN_PASS:
            session['logged_in'] = True
            return redirect(url_for('main.index'))
        error = "用户名或密码错误"
    return render_template('login.html', error=error)

@main_bp.route('/logout')
def logout():
    session.clear()
    return redirect(url_for('main.login'))

# ================= 4. 页面渲染路由 (已移除预测页面) =================

@main_bp.route('/')
def index(): return render_template('dashboard.html', active_page='dashboard')

@main_bp.route('/behavior')
def behavior(): return render_template('behavior.html', active_page='behavior')

@main_bp.route('/channel')
def channel(): return render_template('channel.html', active_page='channel')

@main_bp.route('/portrait')
def portrait(): return render_template('portrait.html', active_page='portrait')

# ================= 5. 业务 API 接口 =================

@main_bp.route('/api/kpi', methods=['POST'])
def get_kpi():
    filters = request.json or {}
    df_f = DataRepository.get_filtered_dataset(filters)
    global_stats = DataRepository.get_global_metrics()
    
    # 1. 计算核心指标
    res = AnalyticsService.calculate_kpis(df_f, global_stats)
    
    # 2. 独立获取图表数据
    funnel = AnalyticsService.get_funnel_data(df_f)
    cat_raw = AnalyticsService.get_category_heat(df_f)
    
    # 将字典转为 ECharts 饼图所需的 [{"name": "A", "value": 1}] 格式
    cat_data = [{'name': c, 'value': v} for c, v in zip(cat_raw['categories'], cat_raw['counts'])] if cat_raw else []
    
    return make_response(data={
        'filtered': res['filtered'],
        'funnel_data': funnel,      
        'category_data': cat_data,  
        'diff': res['diff']
    })

@main_bp.route('/api/device_preference', methods=['POST'])
def device_preference():
    df = DataRepository.get_filtered_dataset(request.json or {})
    return make_response(data=AnalyticsService.get_device_data(df))

@main_bp.route('/api/category_heat', methods=['POST'])
def category_heat():
    df = DataRepository.get_filtered_dataset(request.json or {})
    return make_response(data=AnalyticsService.get_category_heat(df))

@main_bp.route('/api/time_vs_purchase', methods=['POST'])
def time_vs_purchase():
    df = DataRepository.get_filtered_dataset(request.json or {})
    return make_response(data=AnalyticsService.get_time_bins_data(df))

@main_bp.route('/api/funnel_data', methods=['POST'])
def funnel_data():
    df = DataRepository.get_filtered_dataset(request.json or {})
    return make_response(data=AnalyticsService.get_funnel_data(df))

@main_bp.route('/api/sankey_data', methods=['POST'])
def sankey_data():
    """获取全链路桑基图数据接口"""
    df = DataRepository.get_filtered_dataset(request.json or {})
    return make_response(data=AnalyticsService.get_sankey_data(df))

@main_bp.route('/api/quadrant_scatter', methods=['POST'])
def quadrant_scatter():
    """获取沉浸度四象限气泡图接口"""
    df = DataRepository.get_filtered_dataset(request.json or {})
    return make_response(data=AnalyticsService.get_quadrant_scatter(df))

@main_bp.route('/api/loyalty_data', methods=['POST'])
def loyalty_data():
    """获取用户忠诚度与满意度对比接口"""
    df = DataRepository.get_filtered_dataset(request.json or {})
    return make_response(data=AnalyticsService.get_loyalty_data(df))

@main_bp.route('/api/behavior_radar', methods=['POST'])
def behavior_radar():
    """获取画像行为雷达数据"""
    df = DataRepository.get_filtered_dataset(request.json or {})
    return make_response(data=AnalyticsService.get_behavior_radar_data(df))

@main_bp.route('/api/significance_data', methods=['POST'])
def significance_data():
    """获取行为特征显著性对比数据"""
    df = DataRepository.get_filtered_dataset(request.json or {})
    return make_response(data=AnalyticsService.get_significance_data(df))

@main_bp.route('/api/category_pareto', methods=['POST'])
def category_pareto():
    df = DataRepository.get_filtered_dataset(request.json or {})
    return make_response(data=AnalyticsService.get_category_pareto_data(df))

@main_bp.route('/api/retention_heatmap', methods=['POST'])
def retention_heatmap():
    df = DataRepository.get_filtered_dataset(request.json or {})
    return make_response(data=AnalyticsService.get_retention_map(df))

@main_bp.route('/api/user_radar', methods=['POST'])
def user_radar():
    df = DataRepository.get_filtered_dataset(request.json or {})
    return make_response(data=AnalyticsService.get_radar_data(df))

@main_bp.route('/api/cluster_scatter', methods=['POST'])
def cluster_scatter():
    df = DataRepository.get_filtered_dataset(request.json or {})
    return make_response(data=AnalyticsService.get_cluster_scatter(df))

@main_bp.route('/api/discount_sensitivity', methods=['POST'])
def discount_sensitivity():
    df = DataRepository.get_filtered_dataset(request.json or {})
    return make_response(data=AnalyticsService.get_discount_data(df))

@main_bp.route('/api/channel_conversion', methods=['POST'])
def channel_conversion():
    df = DataRepository.get_filtered_dataset(request.json or {})
    return make_response(data=AnalyticsService.get_channel_conversion(df))

@main_bp.route('/api/data_snapshot', methods=['POST'])
def data_snapshot():
    # 1. 获取过滤后的 DataFrame
    df = DataRepository.get_filtered_dataset(request.json or {})
    
    # 2. 直接转换为字典列表，避免在路由层使用复杂的 Pandas 操作引发 500 报错
    all_records = df.fillna("").to_dict(orient='records')
    
    if not all_records:
        # 注意：这里的 make_response 请保持您系统原本的写法（有些系统是 jsonify）
        return make_response(data=[]) 
        
    # 3. 使用纯 Python 进行分类 (强兼容性)
    buyers = [r for r in all_records if str(r.get('PurchaseStatus')) in ['1', '1.0']]
    non_buyers = [r for r in all_records if str(r.get('PurchaseStatus')) not in ['1', '1.0']]
    
    # 4. 强制均衡抽样：硬编码总数 10，避免 Config 变量未定义报错
    max_rows = 10
    n_buyers = min(4, len(buyers)) # 尽量保证有 4 个购买过的用户
    n_non_buyers = min(max_rows - n_buyers, len(non_buyers))
    
    # 5. 组合并打乱顺序
    sampled = random.sample(buyers, n_buyers) + random.sample(non_buyers, n_non_buyers)
    random.shuffle(sampled)
    
    # 返回数据
    return make_response(data=sampled)

@main_bp.route('/api/export_csv', methods=['POST'])
def export_csv():
    df = DataRepository.get_filtered_dataset(request.json or {})
    csv_data = df.to_csv(index=False, encoding='utf-8-sig')
    return Response(csv_data, mimetype="text/csv", headers={"Content-disposition": "attachment; filename=data_export.csv"})