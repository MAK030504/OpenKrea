// Apache-2.0 ONNX exports. Fetch and verify only this exact set of files.
export const inputModels = {
  speech: {
    modelId: 'Xenova/whisper-tiny.en',
    revision: '79fb389fc764e7c395bd330e9531d9d32ada7049',
    task: 'automatic-speech-recognition',
    label: 'dictation',
    dtype: 'q8',
    assets: {
      'config.json': [2202, '37a1073be00d19118c06557896c7c148598f4d8277edc0f5bc07c9f5554839f1'],
      'preprocessor_config.json': [339, 'a6a76d28c93edb273669eb9e0b0636a2bddbb1272c3261e47b7ca6dfdbac1b8d'],
      'generation_config.json': [1590, '132c95ba9db45f4498f2eab3fea7c1d6a174005010f8f6b7d20cfd5e9795996b'],
      'tokenizer_config.json': [835, 'e082c1ad251541bf277967a703252cddd4bb37a71a43737e03d050c22ec08238'],
      'tokenizer.json': [2128494, 'c6ee8f089220a5b1188f6426456772572671c6141ae007eecb83c6a8349f5deb'],
      'onnx/decoder_model_merged_quantized.onnx': [30727382, 'dbb2e063b7fbc41d9803b9698f93ecb035c50cbb3fb87b56cb131e4a5eb99059'],
      'onnx/encoder_model_quantized.onnx': [10124913, '8cc3c6f8563d1b3fbd2c5af9f64c2bed8b020bc593c402d1ef53b9f08fbf1b90'],
    },
  },
  picture: {
    modelId: 'webnn/mobilenet-v2',
    revision: '95fe874b868c1966ffd84b4d554c13542e4a250b',
    task: 'image-classification',
    label: 'picture recognition',
    dtype: 'fp16',
    assets: {
      'config.json': [69979, '289cbba051c3ccf23cedf9d33c1fb2fde598beb7f5ae690173d2adb10c93e7fd'],
      'preprocessor_config.json': [410, 'c5dad07e638b787156e18cdeb9bfc46032aa596e1c336f8a1229b7c4c6a62216'],
      'onnx/model_fp16.onnx': [7024564, 'c0e1949d4c9642f568180be739951518f519097f88370381c5a17044b82f168d'],
    },
  },
}
