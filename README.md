# Pet Avatar Studio

本项目是一个可公开部署的宠物手绘头像生成页，包含本地 Python 后端、实时同步、头像管理和 SVG/PNG 下载。

## 本地运行

```bash
python3 server.py
```

打开 `http://127.0.0.1:8123`。

## 部署到 Render

1. 把这个项目推到 GitHub。
2. 登录 Render，新建 `Web Service`，连接你的仓库。
3. 如果使用仓库根目录中的 [render.yaml](/Users/gaga/Documents/New%20project/render.yaml)，Render 会自动读取：
   - `buildCommand`: `pip install -r requirements.txt`
   - `startCommand`: `python3 server.py`
   - `healthCheckPath`: `/healthz`
4. 部署完成后，Render 会分配一个公开的 `onrender.com` 链接。

## 注意

- 当前头像数据存放在本地文件 [data/avatars.json](/Users/gaga/Documents/New%20project/data/avatars.json)。
- 如果部署平台没有持久化磁盘，重启或重新部署后数据会丢失。
- 如果你要正式上线，下一步建议把数据换成数据库或对象存储。
