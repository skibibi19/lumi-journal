import { Platform } from 'react-native';
import { File, UploadType } from 'expo-file-system';

export interface GeminiUploadedFile {
  fileUri: string;
  fileName: string;
  mimeType: string;
}

const GEMINI_FILES_UPLOAD_BASE = 'https://generativelanguage.googleapis.com/upload/v1beta/files';
const GEMINI_FILES_API_BASE = 'https://generativelanguage.googleapis.com/v1beta';

/**
 * Streams a local video clip directly to the Gemini Files API using resumable binary upload
 * (ZERO base64 RAM bloat on iOS!) and waits until Gemini marks the file state ACTIVE.
 */
export async function uploadVideoToGeminiFiles(opts: {
  apiKey: string;
  fileUri: string;
  mimeType: string;
  displayName?: string;
  onProgress?: (stage: string, pct?: number) => void;
}): Promise<GeminiUploadedFile> {
  const key = opts.apiKey.trim();
  if (!key) {
    throw new Error('Cần gắn Gemini API Key trong Cài đặt (CFG) để phân tích video.');
  }

  let byteSize = 0;
  let webBlob: Blob | null = null;
  let nativeFile: File | null = null;

  if (Platform.OS === 'web') {
    opts.onProgress?.('Đang chuẩn bị file video...', 5);
    const resp = await fetch(opts.fileUri);
    webBlob = await resp.blob();
    byteSize = webBlob.size;
  } else {
    nativeFile = new File(opts.fileUri);
    if (!nativeFile.exists) {
      throw new Error('Không đọc được file video đã chọn trên máy.');
    }
    byteSize = nativeFile.size ?? 0;
  }

  if (byteSize <= 0) {
    throw new Error('File video trống hoặc không hợp lệ.');
  }
  if (byteSize > 250 * 1024 * 1024) {
    throw new Error('Video lớn hơn 250 MB — bạn hãy cắt ngắn dưới 2 phút để AI phân tích nhanh hơn nhé.');
  }

  // Step 1: Initiate resumable upload session
  opts.onProgress?.('1/3 Đang khởi tạo phiên tải clip lên Gemini...', 12);
  const startRes = await fetch(
    `${GEMINI_FILES_UPLOAD_BASE}?key=${encodeURIComponent(key)}`,
    {
      method: 'POST',
      headers: {
        'X-Goog-Upload-Protocol': 'resumable',
        'X-Goog-Upload-Command': 'start',
        'X-Goog-Upload-Header-Content-Length': String(byteSize),
        'X-Goog-Upload-Header-Content-Type': opts.mimeType,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        file: {
          display_name: opts.displayName || `vault-clip-${Date.now()}`,
        },
      }),
    }
  );

  if (!startRes.ok) {
    const errText = await startRes.text().catch(() => '');
    throw new Error(
      `Không tạo được phiên tải video lên Gemini (${startRes.status}): ${errText.slice(0, 140)}`
    );
  }

  const uploadUrl =
    startRes.headers.get('x-goog-upload-url') ||
    startRes.headers.get('X-Goog-Upload-URL');
  if (!uploadUrl) {
    throw new Error('Gemini không trả về địa chỉ upload video.');
  }

  // Step 2: Binary stream upload (native expo-file-system UploadType.BINARY_CONTENT on iOS/Android)
  opts.onProgress?.('1/3 Đang tải clip lên Gemini Files API...', 20);
  let uploadJson: { file?: { name?: string; uri?: string; state?: string; mimeType?: string } };

  if (Platform.OS === 'web' && webBlob) {
    const upRes = await fetch(uploadUrl, {
      method: 'POST',
      headers: {
        'Content-Length': String(byteSize),
        'X-Goog-Upload-Offset': '0',
        'X-Goog-Upload-Command': 'upload, finalize',
      },
      body: webBlob,
    });
    if (!upRes.ok) {
      const t = await upRes.text().catch(() => '');
      throw new Error(`Lỗi tải video lên Gemini (${upRes.status}): ${t.slice(0, 140)}`);
    }
    uploadJson = await upRes.json();
  } else if (nativeFile) {
    const upResult = await nativeFile.upload(uploadUrl, {
      httpMethod: 'POST',
      uploadType: UploadType.BINARY_CONTENT,
      headers: {
        'X-Goog-Upload-Offset': '0',
        'X-Goog-Upload-Command': 'upload, finalize',
        'Content-Type': opts.mimeType,
      },
      onProgress: ({ bytesSent, totalBytes }) => {
        const denom = totalBytes > 0 ? totalBytes : byteSize;
        const pct = Math.min(72, Math.max(20, Math.round(20 + (bytesSent / Math.max(1, denom)) * 52)));
        opts.onProgress?.(`1/3 Đang tải clip (${Math.round((bytesSent / Math.max(1, denom)) * 100)}%)...`, pct);
      },
    });
    if (upResult.status < 200 || upResult.status >= 300) {
      throw new Error(
        `Lỗi tải video lên Gemini (${upResult.status}): ${upResult.body.slice(0, 140)}`
      );
    }
    uploadJson = JSON.parse(upResult.body);
  } else {
    throw new Error('Không thể khởi tạo luồng tải video.');
  }

  const fileName = uploadJson?.file?.name;
  const initialUri = uploadJson?.file?.uri;
  let state = uploadJson?.file?.state || 'PROCESSING';

  if (!fileName || !initialUri) {
    throw new Error('Gemini chưa trả về mã file sau khi tải lên.');
  }
  let fileUri: string = initialUri;

  // Step 3: Poll until Gemini finishes indexing video frames + audio track
  const pollStart = Date.now();
  let pollAttempt = 0;
  while (state === 'PROCESSING') {
    if (Date.now() - pollStart > 55000) {
      throw new Error('Gemini xử lý video lâu hơn dự kiến (>55s). Thử cắt clip ngắn hơn dưới 60s nhé.');
    }
    pollAttempt++;
    opts.onProgress?.(
      `2/3 Gemini đang giải mã khung hình & âm thanh...`,
      Math.min(86, 74 + pollAttempt * 2)
    );
    await new Promise((r) => setTimeout(r, 1500));
    const checkRes = await fetch(
      `${GEMINI_FILES_API_BASE}/${fileName}?key=${encodeURIComponent(key)}`
    );
    if (checkRes.ok) {
      const info = await checkRes.json();
      state = info?.state || 'ACTIVE';
      if (info?.uri) fileUri = info.uri;
    }
  }

  if (state === 'FAILED') {
    throw new Error('Gemini không đọc được định dạng video này — thử lưu lại clip MP4 chuẩn nhé.');
  }

  opts.onProgress?.('3/3 AI Coach đang đối chiếu với lịch tập của bạn...', 90);
  return {
    fileUri,
    fileName,
    mimeType: uploadJson?.file?.mimeType || opts.mimeType,
  };
}

/**
 * Best-effort cleanup of the temporary uploaded clip from Gemini Files API after analysis.
 */
export function deleteGeminiFileSilently(apiKey: string, fileName?: string): void {
  const key = apiKey.trim();
  if (!key || !fileName) return;
  fetch(`${GEMINI_FILES_API_BASE}/${fileName}?key=${encodeURIComponent(key)}`, {
    method: 'DELETE',
  }).catch(() => {});
}
