import os

class Config:
    """系统全局配置中控台"""
    
    # 1. 路径配置
    BASE_DIR = os.path.dirname(os.path.abspath(__file__))
    DB_PATH = os.path.join(BASE_DIR, 'database', 'ecommerce.db')
    
    # 2. 安全配置
    SECRET_KEY = os.environ.get('SECRET_KEY') or 'ecommerce-analysis-secret-2026'
    ADMIN_USER = "admin"
    ADMIN_PASS = "admin123"
    
    # 3. 数据库配置
    SQLALCHEMY_DATABASE_URI = f'sqlite:///{DB_PATH}'
    
    # 4. 性能与资源配置
    CACHE_TIMEOUT = 3600  # 静态资源缓存时间
    MAX_SNAPSHOT_ROWS = 10 # 首页快照显示行数
    SCATTER_SAMPLE_SIZE = 1000 # 散点图抽样数