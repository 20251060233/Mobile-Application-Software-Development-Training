/* ================================================================
 * a-input.js  ——  同学 A 负责的【笔记录入模块】
 *
 * 本模块职责（报告"实现部分"可直接引用）：
 *   1) 监听 Cordova deviceready 事件，初始化各控件
 *   2) 实现表单校验（书名、日期必填，其他选填）
 *   3) 调用 cordova-plugin-datepicker 选择阅读日期
 *   4) 调用 cordova-plugin-camera 拍照 / 从相册选图，
 *      把图片压缩后转换成 base64 字符串存储
 *   5) 把表单数据组装成笔记对象，调用 storage.saveNote() 持久化
 *
 * 重点：所有 Cordova 插件都必须在 deviceready 之后才能用，
 *       浏览器调试时（没有这些插件）代码里写了友好提示。
 * ================================================================ */

// 当前选中的图片 base64（全局变量，提交时塞进笔记对象）
let selectedImageBase64 = '';

// Cordova 启动后才绑定事件（真机上触发；浏览器上 DOMContentLoaded 时也兜底绑定）
function initInputModule() {
  bindFormSubmit();
  bindDatePicker();
  bindCameraButtons();
  bindImageRemove();

  // 设置今天为默认日期（改善用户体验）
  document.getElementById('inputDate').value = formatDate(new Date());
}

/* ---------- 1. 表单校验 + 提交保存 ---------- */
function bindFormSubmit() {
  const form = document.getElementById('noteForm');
  form.addEventListener('submit', function (e) {
    e.preventDefault();

    // Bootstrap 原生校验：给 form 加 was-validated 类会触发 :invalid 样式
    if (!form.checkValidity()) {
      form.classList.add('was-validated');
      toast('请填写必填项（书名、阅读日期）', 'error');
      return;
    }

    // 组装笔记对象 —— 直接对应 storage.js 里约定的数据结构
    const note = {
      bookName: trimVal('inputBookName'),
      author:   trimVal('inputAuthor'),
      tag:      document.getElementById('inputTag').value,
      date:     document.getElementById('inputDate').value,
      excerpt:  trimVal('inputExcerpt'),
      feeling:  trimVal('inputFeeling'),
      imgBase64: selectedImageBase64,
      rating:   parseInt(document.getElementById('inputRating').value, 10),
      status:   document.getElementById('inputStatus').value
    };

    // 写入 localStorage（同学 A 和 B 共用的 data layer）
    saveNote(note);

    toast('✅ 笔记保存成功！', 'success');
    resetForm();
  });
}

/* 辅助：获取 input 文本值并去首尾空格 */
function trimVal(id) {
  return (document.getElementById(id).value || '').trim();
}

/* 保存后重置表单 + 清空图片 + 重置校验状态 */
function resetForm() {
  document.getElementById('noteForm').reset();
  document.getElementById('noteForm').classList.remove('was-validated');
  document.getElementById('inputDate').value = formatDate(new Date());
  document.getElementById('inputRating').value = '3';
  document.getElementById('inputStatus').value = '读完';
  selectedImageBase64 = '';
  document.getElementById('imagePreviewArea').classList.add('d-none');
}

/* ---------- 2. 日期选择（cordova-plugin-datepicker） ---------- */
/*
 * 插件官方文档：https://github.com/Vitalyii/cordova-plugin-datepicker
 * 调用方式：cordova.plugins.DatePicker.show(options, successCallback, errorCallback)
 *
 * 为什么用这个插件而不是 <input type="date">？
 *   <input type="date"> 在 Android WebView 里可能会被原生 WebView 自己的日期控件接管，
 *   但不同手机 ROM 表现不一致；用 datepicker 插件能保证 UI 一致、可控、可自定义颜色。
 *
 * 浏览器调试时插件不存在 —— 写了 fallback：退化成原生 <input type="date">
 * 这样 cordova serve 调试也能选日期，真机构建时自动用插件。
 */
function bindDatePicker() {
  const input = document.getElementById('inputDate');
  // readonly 保证点击只触发日期选择器，不能手动输入非法日期
  input.setAttribute('readonly', 'readonly');

  input.addEventListener('click', function () {
    // 先检查 Cordova 插件是否加载成功（只有 deviceready 之后才存在）
    if (window.cordova && cordova.plugins && cordova.plugins.DatePicker) {
      // === 真机路径：调用原生日期选择器 ===
      cordova.plugins.DatePicker.show(
        {
          mode:        'date',                  // 日期模式（可选 time / datetime）
          date:        input.value ? new Date(input.value) : new Date(),  // 初始化时间
          minDate:     new Date(2000, 0, 1),    // 最早可选 2000-01-01
          maxDate:     new Date(),              // 最晚今天（阅读日期不可能是未来）
          okText:      '确定',
          cancelText:  '取消',
          titleText:   '选择阅读日期'
        },
        function (timestamp) {
          // 用户选完 → success 回调拿到时间戳（毫秒）
          if (timestamp) {
            input.value = formatDate(new Date(timestamp));
            input.classList.remove('is-invalid');
          }
        },
        function (error) {
          // 用户点取消 / 插件异常 → 不更新日期
          console.log('datepicker cancelled or error:', error);
        }
      );
    } else {
      // === 浏览器调试 fallback：退化成原生 type=date ===
      // 动态改 type 让浏览器弹自己的日期选择框
      input.removeAttribute('readonly');
      input.type = 'date';
      input.showPicker && input.showPicker();  // 新浏览器支持 showPicker() 直接弹出
      input.addEventListener('change', function handler() {
        input.setAttribute('readonly', 'readonly');
        input.type = 'text';
        input.removeEventListener('change', handler);
      });
    }
  });
}

/* 日期格式化工具 → "YYYY-MM-DD" */
function formatDate(d) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

/* ---------- 3. 相机拍照 / 相册选图（cordova-plugin-camera） ---------- */
/*
 * 插件官方文档：https://cordova.apache.org/docs/en/latest/reference/cordova-plugin-camera/
 * 核心 API：navigator.camera.getPicture(success, error, options)
 *
 * 关键参数说明：
 *   sourceType         = Camera.PictureSourceType.CAMERA  / .PHOTOLIBRARY
 *                       决定从相机拍还是从相册选
 *   destinationType    = Camera.DestinationType.DATA_URL
 *                       直接返回 base64（而不是文件路径），方便塞进 localStorage
 *   quality            = 50   ← 重要！压缩图片质量，不然一张封面 3MB+，localStorage 存不下几张
 *   allowEdit          = true ← 允许用户拍完后裁切一下，体验更好
 *
 * 踩坑记录（报告"学习体会"可写）：
 *   a) 如果不传 quality 默认 100，小米/华为相机拍一张 2~4MB，base64 还会膨胀 33%，
 *      存入 localStorage 后容易触发 QUOTA_EXCEEDED_ERR；quality 50 足够显示清晰缩略图
 *   b) Android 13+ 拍照需要 CAMERA 和 READ_MEDIA_IMAGES 权限，config.xml 里会自动加
 *   c) 浏览器里 navigator.camera 不存在 → fallback 到 <input type="file" accept="image/*">
 */
function bindCameraButtons() {
  document.getElementById('btnCamera').addEventListener('click', () => takePhoto(0));
  document.getElementById('btnGallery').addEventListener('click', () => takePhoto(1));
}

function takePhoto(sourceType /* 0=相机, 1=相册 */) {
  // === 真机路径 ===
  if (navigator.camera && navigator.camera.getPicture) {
    navigator.camera.getPicture(
      function (imageData) {
        // 成功：imageData 就是 base64 字符串
        // 前缀加上 data:image/jpeg;base64, 才能给 <img src=""> 用
        const fullBase64 = 'data:image/jpeg;base64,' + imageData;
        handleImage(fullBase64);
      },
      function (errorMsg) {
        // 失败：用户拒绝权限 / 点取消 / 插件异常
        console.log('camera error:', errorMsg);
        if (errorMsg !== 'Camera cancelled.') {
          toast('相机调用失败，请检查权限', 'error');
        }
      },
      {
        // ====== 关键配置（报告"实现思路"可逐条解释） ======
        quality:           50,                                    // 压缩质量（0~100）
        destinationType:   Camera.DestinationType.DATA_URL,       // 返回 base64 字符串
        sourceType:        sourceType,                            // 来源：CAMERA / PHOTOLIBRARY
        allowEdit:         true,                                  // 拍完后允许编辑裁切
        encodingType:      Camera.EncodingType.JPEG,              // 统一存 JPEG
        targetWidth:       1280,                                  // 最长边限制 1280px，进一步缩体积
        targetHeight:      1280,
        saveToPhotoAlbum:  false                                  // 不重复存系统相册（节省空间）
      }
    );
  } else {
    // === 浏览器调试 fallback ===
    // 动态创建一个 <input type="file"> 让用户选本地图片
    const fileInput = document.createElement('input');
    fileInput.type = 'file';
    fileInput.accept = 'image/*';
    if (sourceType === 0) fileInput.setAttribute('capture', 'environment');  // 直接调后置摄像头（手机浏览器）

    fileInput.addEventListener('change', function () {
      const file = this.files && this.files[0];
      if (!file) return;
      // FileReader 把本地图片读成 base64
      const reader = new FileReader();
      reader.onload = e => handleImage(e.target.result);
      reader.readAsDataURL(file);
    });
    fileInput.click();
  }
}

/* 拿到 base64 后的统一处理：预览 + 存储到全局变量 */
function handleImage(base64) {
  selectedImageBase64 = base64;

  // 显示预览（Bootstrap img-fluid + rounded）
  const previewArea = document.getElementById('imagePreviewArea');
  document.getElementById('imagePreview').src = base64;
  previewArea.classList.remove('d-none');

  // 提示一下图片大小（调试用，报告里可以说加了用户感知反馈）
  const sizeKB = Math.round((base64.length * 3 / 4) / 1024);  // base64 比原文件大 ~33%
  console.log('图片已选择，原始大小 ≈', sizeKB, 'KB');
  if (sizeKB > 1500) {
    toast('图片较大（>' + Math.round(sizeKB / 1024, 1) + 'MB），可能占空间', '');
  }
}

/* ---------- 4. 移除已选图片 ---------- */
function bindImageRemove() {
  document.getElementById('btnRemoveImage').addEventListener('click', function () {
    selectedImageBase64 = '';
    document.getElementById('imagePreviewArea').classList.add('d-none');
    document.getElementById('imagePreview').src = '';
  });
}

/* ---------- 5. Cordova 启动入口 ----------
 * deviceready 是 Cordova 应用生命周期中最关键的事件：
 *   - 浏览器调试不会触发（window.cordova 不存在）
 *   - 真机 WebView 加载完 cordova.js 后触发
 *   - 所有 cordova.* 插件必须在这个事件之后调用，否则报 undefined
 *
 * 这里做了"双保险"：两个事件哪个先到都初始化
 */
document.addEventListener('deviceready', initInputModule, false);
document.addEventListener('DOMContentLoaded', initInputModule, false);
