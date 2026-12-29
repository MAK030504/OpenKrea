import { option } from './controls.js'

const slider = (id, title, value = 0, min = 0, max = 100) =>
  '<label>' + title + '<input type="range" id="' + id + '" min="' + min +
    '" max="' + max + '" value="' + value + '"><output></output></label>'

export function enhanceView(badge, label) {
  return `<div class="editDesk enhanceDesk">
    <section id="picture">
      <div class="enhanceToolbar">
        <button id="change">Change image</button><button id="uploadPhoto">Upload</button>
        <button id="undoEnhance">Undo</button><button id="redoEnhance">Redo</button>
        <small id="resolutionInfo"></small>
      </div>
      <div id="enhanceViewport">
        <div id="enhanceBox">
          <canvas id="result" aria-label="Enhanced image"></canvas>
          <canvas id="before" aria-label="Original image"></canvas>
          <div id="tileGuides"></div><i id="faceGuide" hidden></i>
        </div>
      </div>
      <div class="enhanceToolbar">
        ${option('enhanceView', 'View', ['Split', 'Result', 'Original', 'Side by side'])}
        <input id="compare" aria-label="Compare original and result" type="range" value="50">
        <label><input id="actualSize" type="checkbox">Actual pixels</label>
        <label id="seamToggle" hidden><input id="showSeams" type="checkbox">Tile lines</label>
      </div>
      <div class="enhanceHistory" aria-label="Saved enhancements" hidden></div>
    </section>
    <section class="properties">
      <h2>${badge('enhancer')}${label('enhancer')}</h2>
      <div class="enhanceToolbar"><button id="saveEnhance">Save edits</button>
      <button class="primary" id="keep">Save to Files</button></div>
      <div class="enhanceToolbar"><button id="exportArt">Download PNG</button>
      <button id="send">Send to Realtime</button></div>
      <small id="enhanceStatus" role="status">Save edits to reopen the original and all layers.</small>
      <button id="stopEnhance" hidden>Stop</button>
      <fieldset>
        ${option('scale', 'Scale', ['2×', '1×', '4×', '8×'])}
        <small>Up to 8,192 pixels per side and 16 megapixels.</small>
        <button id="superResolution">AI upscale 2×</button><small id="aiInfo"></small>
        <details id="creativeDetail">
          <summary>Creative details</summary>
          <label>Model<select id="enhanceModel">
            <option value="local">Local · One pass</option>
            <option value="tiles">Local · High resolution</option>
            <option value="fal">Clarity · Paid fal key</option>
          </select></label>
          <small id="enhanceCost"></small>
          ${option('scene', 'Scene', ['Auto', 'Portrait', 'Landscape', 'Product', 'Illustration'])}
          <textarea id="detailPrompt" aria-label="Detail prompt" maxlength="1800" rows="3" placeholder="Optional · Fine fabric weave, soft natural light"></textarea>
          ${slider('denoiseDetail', 'AI strength', 33, 5)}
          <div id="claritySettings" hidden>${slider('likeness', 'Keep structure', 60)}</div>
          <button id="enhanceDetail">Generate details</button>
          <small id="detailInfo" role="status"></small>
          <button id="clearDetail" hidden>Clear details</button>
          ${slider('resemblance', 'Resemblance', 38)}
          <label>Match color<input id="detailColor" type="checkbox" checked></label>
        </details>
        ${slider('sharp', 'Sharpness', 28)}
        ${slider('soften', 'Denoise')}
        ${slider('texture', 'Texture', 0, 0, 60)}
        <details id="facePanel">
          <summary>Protect a face</summary>
          <small>Position the oval over a face, then blend back the original features.</small>
          ${slider('faceX', 'Across', 50)}${slider('faceY', 'Down', 40)}
          ${slider('faceSize', 'Size', 35, 2)}
          ${slider('faceRestore', 'Restore', 0)}
        </details>
        <details id="enhanceColors"><summary>Light and color</summary>
          ${slider('light', 'Brightness', 100, 20, 180)}
          ${slider('contrast', 'Contrast', 115, 20, 180)}
          ${slider('color', 'Saturation', 100, 0, 200)}
          <button id="sceneSource">Color from another photo</button>
          <div id="sceneControls" hidden><img id="scenePreview" alt="Color reference">
          ${slider('sceneMix', 'Color mix', 50)}
          <button id="removeScene">Remove reference</button></div>
        </details>
      </fieldset>
    </section>
  </div>`
}
