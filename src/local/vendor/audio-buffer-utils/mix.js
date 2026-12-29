// audiojs/audio-buffer-utils index.js, 1be57a8c7ab09745fd54e4f367190a5c27e71f4b.
// MIT, see public/licenses/audio-buffer-utils.txt. ES module subset for
// prevalidated AudioBuffers. Repeat a mono channel across a stereo mix.
export function mix (bufferA, bufferB, ratio, offset) {
	if (ratio == null) ratio = 0.5;
	var fn = ratio instanceof Function ? ratio : function (a, b) {
		return a * (1 - ratio) + b * ratio;
	};

	if (offset == null) offset = 0;
	else if (offset < 0) offset += bufferA.length;

	for (var channel = 0; channel < bufferA.numberOfChannels; channel++) {
		var aData = bufferA.getChannelData(channel);
		var bData = bufferB.getChannelData(channel % bufferB.numberOfChannels);

		for (var i = offset, j = 0; i < bufferA.length && j < bufferB.length; i++, j++) {
			aData[i] = fn.call(bufferA, aData[i], bData[j], j, channel);
		}
	}

	return bufferA;
}
