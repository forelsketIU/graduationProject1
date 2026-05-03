from flask import Flask
from config import Config

def create_app():
    """
    应用工厂函数：
    1. 初始化 Flask 实例
    2. 加载中控化配置
    3. 注册业务蓝图
    """
    app = Flask(__name__)

    # 1. 核心适配：从 Config 类导入所有配置项
    # 这包括了 SECRET_KEY, SQLALCHEMY_DATABASE_URI 等
    app.config.from_object(Config)

    # 2. 配置 Session 安全性
    # 确保 session 在浏览器关闭后不会立即失效（除非在 Config 中另有设置）
    app.secret_key = app.config['SECRET_KEY']

    # 3. 注册蓝图 (Blueprint)
    # 采用延迟导入，防止循环依赖
    from .routes import main_bp
    app.register_blueprint(main_bp)

    # 4. 可选：配置静态文件缓存时间
    # 答辩亮点：通过配置提升前端静态资源加载性能
    app.config['SEND_FILE_MAX_AGE_DEFAULT'] = app.config.get('CACHE_TIMEOUT', 3600)

    print("🚀 App: Flask 应用已根据中控化配置成功初始化")
    
    return app