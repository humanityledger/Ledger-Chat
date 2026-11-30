import { ImageResponse } from 'next/og';
import fs from 'fs';
import path from 'path';

export const size = { width: 32, height: 32 };
export const contentType = 'image/png';

export default function Icon() {
  let dataUrl = '';
  try {
    const filePath = path.join(process.cwd(), 'public', 'worldmap.png');
    const buffer = fs.readFileSync(filePath);
    dataUrl = `data:image/png;base64,${buffer.toString('base64')}`;
  } catch {}

  return new ImageResponse(
    (
      <div
        style={{
          width: 32,
          height: 32,
          background: '#FFFFFF',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          borderRadius: 16,
          padding: 3,
        }}
      >
        {dataUrl ? (
          <img
            src={dataUrl}
            width="26"
            height="26"
            style={{ objectFit: 'contain' }}
          />
        ) : (
          <div
            style={{
              fontFamily: 'sans-serif',
              fontSize: 14,
              fontWeight: 700,
              color: '#1C1C1E',
            }}
          >
            HL
          </div>
        )}
      </div>
    ),
    { ...size }
  );
}
