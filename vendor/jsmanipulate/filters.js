/**
 * Contains common filter functions.
 */
function FilterUtils(){
	this.HSVtoRGB = function (h, s, v){
	    var r, g, b;
	    var i = Math.floor(h * 6);
	    var f = h * 6 - i;
	    var p = v * (1 - s);
	    var q = v * (1 - f * s);
	    var t = v * (1 - (1 - f) * s);
	    switch(i % 6){
	        case 0: r = v, g = t, b = p; break;
	        case 1: r = q, g = v, b = p; break;
	        case 2: r = p, g = v, b = t; break;
	        case 3: r = p, g = q, b = v; break;
	        case 4: r = t, g = p, b = v; break;
	        case 5: r = v, g = p, b = q; break;
	    }
	    return [r * 255, g * 255, b * 255];
	}
	this.RGBtoHSV = function (r, g, b){
	    r = r/255, g = g/255, b = b/255;
	    var max = Math.max(r, g, b), min = Math.min(r, g, b);
	    var h, s, v = max;
	    var d = max - min;
	    s = max == 0 ? 0 : d / max;
	    if(max == min){
	        h = 0;
	    }else{
	        switch(max){
	            case r: h = (g - b) / d + (g < b ? 6 : 0); break;
	            case g: h = (b - r) / d + 2; break;
	            case b: h = (r - g) / d + 4; break;
	        }
	        h /= 6;
	    }
	    return [h, s, v];
	}
	this.getPixel = function (pixels,x,y,width,height){
	  	var pix = (y*width + x)*4;
	  	if (x < 0 || x >= width || y < 0 || y >= height) {
	  		return [pixels[((this.clampPixel(y, 0, height-1) * width) + this.clampPixel(x, 0, width-1))*4],
	  		pixels[((this.clampPixel(y, 0, height-1) * width) + this.clampPixel(x, 0, width-1))*4 + 1],
	  		pixels[((this.clampPixel(y, 0, height-1) * width) + this.clampPixel(x, 0, width-1))*4 + 2],
	  		pixels[((this.clampPixel(y, 0, height-1) * width) + this.clampPixel(x, 0, width-1))*4 + 3]];
	  	}
	  	return [pixels[pix],pixels[pix+1],pixels[pix+2],pixels[pix+3]]
   }
   var haveNextGaussian = false;
   var nextGaussian;
   this.gaussianRandom = function(){
   		if(haveNextGaussian){
   			haveNextGaussian = false;
   			return nextGaussian;
   		} else {
   			var v1, v2, s;
   			do {
   				v1 = 2 * Math.random() - 1;
   				v2 = 2 * Math.random() - 1;
   				s = v1 * v1 + v2 * v2;
   			} while (s >= 1 || s == 0);
   			var mult = Math.sqrt(-2 * Math.log(s)/s);
   			nextGaussian = v2 * mult;
   			haveNextGaussian = true;
   			return v1 * mult;
   		}
   }
   this.clampPixel = function (x,a,b){
  		return (x < a) ? a : (x > b) ? b : x;
   }
   this.triangle = function(x){
   		var r = this.mod(x, 1);
   		return 2*(r < 0.5 ? r : 1-r);
   }
   this.mod = function(a,b){
   		var n = parseInt(a/b);
   		a -= n*b;
   		if(a < 0){
   			return a + b;
   		}
   		return a;
   }
  this.mixColors = function(t, rgb1, rgb2){
  	var r = this.linearInterpolate(t,rgb1[0],rgb2[0]);
  	var g = this.linearInterpolate(t,rgb1[1],rgb2[1]);
  	var b = this.linearInterpolate(t,rgb1[2],rgb2[2]);
  	var a = this.linearInterpolate(t,rgb1[3],rgb2[3]);
  	return [r,g,b,a];
  }

  this.linearInterpolate = function(t,a,b){
  	return a + t * (b-a);
  }
  this.bilinearInterpolate = function (x,y,nw,ne,sw,se){
	  	var m0, m1;
		var r0 = nw[0]; var g0 = nw[1]; var b0 = nw[2]; var a0 = nw[3];
		var r1 = ne[0]; var g1 = ne[1]; var b1 = ne[2]; var a1 = ne[3];
		var r2 = sw[0]; var g2 = sw[1]; var b2 = sw[2]; var a2 = sw[3];
		var r3 = se[0]; var g3 = se[1]; var b3 = se[2]; var a3 = se[3];
		var cx = 1.0 - x; var cy = 1.0 - y;

		m0 = cx * a0 + x * a1;
		m1 = cx * a2 + x * a3;
		var a = cy * m0 + y * m1;

		m0 = cx * r0 + x * r1;
		m1 = cx * r2 + x * r3;
		var r = cy * m0 + y * m1;

		m0 = cx * g0 + x * g1;
		m1 = cx * g2 + x * g3;
		var g = cy * m0 + y * m1;

		m0 = cx * b0 + x * b1;
		m1 = cx * b2 + x * b3;
		var b =cy * m0 + y * m1;
		return [r,g,b,a];
  }
  this.tableFilter = function (inputData, table, width, height){
  	for (var y = 0; y < height; y++) {
        for (var x = 0; x < width; x++) {
            var pixel = (y*width + x)*4;
            for(var i = 0; i < 3; i++){
            	inputData[pixel+i] = table[inputData[pixel+i]];
        	}
        }
    }
  }
  this.convolveFilter = function(inputData, matrix, width, height){
	var outputData = [];
	var rows, cols;
	rows = cols = Math.sqrt(matrix.length);
	var rows2 = parseInt(rows/2);
	var cols2 = parseInt(cols/2);
	var trace = true;
	for(var y = 0; y < height; y++){
 		for (var x = 0; x < width; x++){
 			var pixel = (y*width + x)*4;
 			var r = 0, g = 0, b = 0;
 			for(var row = -rows2; row <= rows2; row++){
 				var iy = y+row;
				var ioffset;
				if (0 <= iy && iy < height) {
					ioffset = iy*width;
				} else {
					ioffset = y*width;
				}
				var moffset = cols*(row+rows2)+cols2;
				for (var col = -cols2; col <= cols2; col++) {
					var f = matrix[moffset+col];

					if (f != 0) {
						var ix = x+col;
						if (!(0 <= ix && ix < width)) {
								ix = x;
						}
						var iPixel = (ioffset+ix)*4;
						r += f * inputData[iPixel];
						g += f * inputData[iPixel+1];
						b += f * inputData[iPixel+2];
					}
				}
 			}
 			outputData[pixel] = parseInt(r+0.5);
 			outputData[pixel+1] = parseInt(g+0.5);
 			outputData[pixel+2] = parseInt(b+0.5);
 			outputData[pixel+3] = inputData[pixel+3];
 		}
 	}
	for(var k = 0; k < outputData.length; k++){
  		inputData[k] = outputData[k];
  	}
  }
  this.transformFilter = function(inputData, transformInverse, width, height){
  	var out = [];
  	var outputData = [];
  	for(var j = 0; j < inputData.length; j++){
  		outputData[j] = inputData[j];
  	}
  	for(var y = 0; y < height; y++){
 		for (var x = 0; x < width; x++){
 			var pixel = (y*width + x)*4;
			transformInverse.apply(this,[x,y,out]);
		  	var srcX = Math.floor(out[0]);
		  	var srcY = Math.floor(out[1]);
		  	var xWeight = out[0]-srcX;
		  	var yWeight = out[1]-srcY;
		  	var nw,ne,sw,se;
		  	if(srcX >= 0 && srcX < width-1 && srcY >= 0 && srcY < height-1){
		  		var i = (width*srcY + srcX)*4;
		  		nw = [inputData[i],inputData[i+1],inputData[i+2],inputData[i+3]];
		  		ne = [inputData[i+4],inputData[i+5],inputData[i+6],inputData[i+7]];
		  		sw = [inputData[i+width*4],inputData[i+width*4+1],inputData[i+width*4+2],inputData[i+width*4+3]];
		  		se = [inputData[i+(width + 1)*4],inputData[i+(width + 1)*4+1],inputData[i+(width + 1)*4+2],inputData[i+(width + 1)*4+3]];

		  	} else {
	  			nw = this.getPixel( inputData, srcX, srcY, width, height );
				ne = this.getPixel( inputData, srcX+1, srcY, width, height );
				sw = this.getPixel( inputData, srcX, srcY+1, width, height );
				se = this.getPixel( inputData, srcX+1, srcY+1, width, height );
		  	}
		  	var rgba = this.bilinearInterpolate(xWeight,yWeight,nw,ne,sw,se);
			outputData[pixel] = rgba[0];
			outputData[pixel + 1] = rgba[1];
			outputData[pixel + 2] = rgba[2];
			outputData[pixel + 3] = rgba[3];
 		}
 	}
 	for(var k = 0; k < outputData.length; k++){
  		inputData[k] = outputData[k];
  	}
  }
}

/**
 * Blurs the image with Gaussian blur.
 */
function BlurFilter(){
	this.name = "Blur";
	this.defaultValues = {
		amount : 3
	};
	this.valueRanges = {
		amount : {min:0, max:10}
	};
	this.filter = function(input,values){
		var width = input.width;
		var width4 = width << 2;
		var height = input.height;
		var inputData = input.data;
		var q;
		var amount = values.amount;
		if (amount < 0.0) {
			amount = 0.0;
		}
		if (amount >= 2.5) {
			q = 0.98711 * amount - 0.96330;
		} else if (amount >= 0.5) {
			q = 3.97156 - 4.14554 * Math.sqrt(1.0 - 0.26891 * amount);
		} else {
			q = 2 * amount * (3.97156 - 4.14554 * Math.sqrt(1.0 - 0.26891 * 0.5));
		}
		var qq = q * q;
		var qqq = qq * q;
		var b0 = 1.57825 + (2.44413 * q) + (1.4281 * qq ) + (0.422205 * qqq);
		var b1 = ((2.44413 * q) + (2.85619 * qq) + (1.26661 * qqq)) / b0;
		var b2 = (-((1.4281 * qq) + (1.26661 * qqq))) / b0;
		var b3 = (0.422205 * qqq) / b0;
		var bigB = 1.0 - (b1 + b2 + b3);
		for (var c = 0; c < 3; c++) {
			if (!values.vertical) for (var y = 0; y < height; y++) {
				var index = y * width4 + c;
				var indexLast = y * width4 + ((width - 1) << 2) + c;
				var pixel = inputData[index];
				var ppixel = pixel;
				var pppixel = ppixel;
				var ppppixel = pppixel;
				for (; index <= indexLast; index += 4) {
					pixel = bigB * inputData[index] + b1 * ppixel + b2 * pppixel + b3 * ppppixel;
					inputData[index] = pixel;
					ppppixel = pppixel;
					pppixel = ppixel;
					ppixel = pixel;
				}
				index = y * width4 + ((width - 1) << 2) + c;
				indexLast = y * width4 + c;
				pixel = inputData[index];
				ppixel = pixel;
				pppixel = ppixel;
				ppppixel = pppixel;
				for (; index >= indexLast; index -= 4) {
					pixel = bigB * inputData[index] + b1 * ppixel + b2 * pppixel + b3 * ppppixel;
					inputData[index] = pixel;
					ppppixel = pppixel;
					pppixel = ppixel;
					ppixel = pixel;
				}
			}
		}
		for (var c = 0; c < 3; c++) {
			if (!values.horizontal) for (var x = 0; x < width; x++) {
				var index = (x << 2) + c;
				var indexLast = (height - 1) * width4 + (x << 2) + c;
				var pixel = inputData[index];
				var ppixel = pixel;
				var pppixel = ppixel;
				var ppppixel = pppixel;
				for (; index <= indexLast; index += width4) {
					pixel = bigB * inputData[index] + b1 * ppixel + b2 * pppixel + b3 * ppppixel;
					inputData[index] = pixel;
					ppppixel = pppixel;
					pppixel = ppixel;
					ppixel = pixel;
				}
				index = (height - 1) * width4 + (x << 2) + c;
				indexLast = (x << 2) + c;
				pixel = inputData[index];
				ppixel = pixel;
				pppixel = ppixel;
				ppppixel = pppixel;
				for (; index >= indexLast; index -= width4) {
					pixel = bigB * inputData[index] + b1 * ppixel + b2 * pppixel + b3 * ppppixel;
					inputData[index] = pixel;
					ppppixel = pppixel;
					pppixel = ppixel;
					ppixel = pixel;
				}
			}
		}
	}
}

/**
 * Adjusts the contrast of the image.
 */
function ContrastFilter(){
	this.name = "Contrast";
	this.defaultValues = {
		amount : 1.0
	};
	this.valueRanges = {
		amount : {min:0.0, max:2.0}
	};
	if(!FilterUtils){
			if(console){
				console.error("Unable to find filterutils.js, please include this file! (Required by " + this.name + " filter)");
			}
			return;
		}
	var filterUtils = new FilterUtils();
	this.filter = function(input,values){
		var width = input.width, height = input.height;
	  	var inputData = input.data;
	  	if(values === undefined){ values = this.defaultValues; }
	  	var amount = (values.amount === undefined) ? this.defaultValues.amount : values.amount;
		if(amount < 0){
			amount = 0.0;
		}
		var table = [];

		for(var i = 0; i < 256; i++){
			table[i] = parseInt(255 * (((i/255)-0.5)*amount+0.5));
		}
	    filterUtils.tableFilter(inputData,table,width,height);
	}
}

/**
 * Highlights the edges of the image.
 */
function EdgeFilter(){
	this.name = "Edge Detection";
	var matrixH = [-1,-2,-1,
		 			0, 0, 0,
		 			1, 2, 1];
	var matrixV = [-1, 0, 1,
		 		   -2, 0, 2,
		 		   -1, 0, 1];
	this.filter = function(input,values){
		var width = input.width, height = input.height;
	  	var inputData = input.data;
	  	var outputData = [];
	  	for (var y = 0; y < height; y++) {
	        for (var x = 0; x < width; x++) {
	            var pixel = (y*width + x)*4;
	            var rh = 0; gh = 0; bh = 0;
	            var rv = 0; gv = 0; bv = 0;
	            for(var row = -1; row <= 1; row++){
	            	var iy = y+row;
	            	var ioffset;
	            	if(iy >= 0 && iy < height){
	            		ioffset = iy*width*4;
	            	} else {
	            		ioffset = y*width*4;
	            	}
	            	var moffset = 3*(row+1)+1;
	            	for(var col = -1; col <= 1; col++){
	            		var ix = x+col;
	            		if(!(ix >= 0 && ix < width)){
	            			ix = x;
	            		}
	            		ix *= 4;
	            		var r = inputData[ioffset+ix];
	            		var g = inputData[ioffset+ix+1];
	            		var b = inputData[ioffset+ix+2];
	            		var h = matrixH[moffset+col];
	            		var v = matrixV[moffset+col];
	            		rh += parseInt(h*r);
	            		bh += parseInt(h*g);
	            		gh += parseInt(h*b);
	            		rv += parseInt(v*r);
	            		gv += parseInt(v*g);
	            		bv += parseInt(v*b);
	            	}
	            }
	            r = parseInt(Math.sqrt(rh*rh + rv*rv) / 1.8);
	            g = parseInt(Math.sqrt(gh*gh + gv*gv) / 1.8);
	            b = parseInt(Math.sqrt(bh*bh + bv*bv) / 1.8);

	            outputData[pixel] = r;
	            outputData[pixel+1] = g;
	            outputData[pixel+2] = b;
	            outputData[pixel+3] = inputData[pixel+3];
	        }
	    }
	    for(var k = 0; k < outputData.length; k++){
  			inputData[k] = outputData[k];
	  	}
	}
}

/**
 * Embosses the image with a simulated light source.
 * Angle and elevation sets the position of the light.
 */
function EmbossFilter(){
	this.name = "Emboss";
	this.defaultValues = {
		height : 1,
		angle : 135,
		elevation : 30
	};
	this.valueRanges = {
		height : {min:1, max:10},
		angle : {min:0, max:360},
	    elevation : {min:0, max:180}
	};
	this.filter = function(input,values){
		var width = input.width, height = input.height;
	  	var inputData = input.data;
	  	if(values === undefined){ values = this.defaultValues; }
	  	var bumpHeight = (values.height === undefined) ? this.defaultValues.height : values.height;
	  	var angle = (values.angle === undefined) ? this.defaultValues.angle : values.angle;
	  	var elevation = (values.elevation === undefined) ? this.defaultValues.elevation : values.elevation;
	  	angle = angle / 180 * Math.PI;
	  	elevation = elevation / 180 * Math.PI;
	  	var width45 = 3 * bumpHeight;
	  	var pixelScale = 255.9;

		var bumpPixels = [];
		var bumpMapWidth = width;
		var bumpMapHeight = height;
		for(var i = 0; i < inputData.length; i+=4){
			bumpPixels[i/4] = (inputData[i] + inputData[i+1] + inputData[i+2])/3
		}
		var Nx, Ny, Nz, Lx, Ly, Lz, Nz2, NzLz, NdotL;
		var shade, background;

		Lx = parseInt(Math.cos(angle) * Math.cos(elevation) * pixelScale);
		Ly = parseInt(Math.sin(angle) * Math.cos(elevation) * pixelScale);
		Lz = parseInt(Math.sin(elevation) * pixelScale);

		Nz = parseInt(6 * 255 / width45);
		Nz2 = Nz * Nz;
		NzLz = Nz * Lz;
		background = Lz;

		var bumpIndex = 0;

	  	for (var y = 0; y < height; y++, bumpIndex += bumpMapWidth) {
	  		var s1 = bumpIndex;
			var s2 = s1 + bumpMapWidth;
			var s3 = s2 + bumpMapWidth;
	        for (var x = 0; x < width; x++, s1++, s2++, s3++) {
	            var pixel = (y*width + x)*4;
	            if (y != 0 && y < height-2 && x != 0 && x < width-2) {
					Nx = bumpPixels[s1-1] + bumpPixels[s2-1] + bumpPixels[s3-1] - bumpPixels[s1+1] - bumpPixels[s2+1] - bumpPixels[s3+1];
					Ny = bumpPixels[s3-1] + bumpPixels[s3] + bumpPixels[s3+1] - bumpPixels[s1-1] - bumpPixels[s1] - bumpPixels[s1+1];
					if (Nx == 0 && Ny == 0){
						shade = background;
					} else if ((NdotL = Nx*Lx + Ny*Ly + NzLz) < 0){
						shade = 0;
					} else {
						shade = parseInt(NdotL / Math.sqrt(Nx*Nx + Ny*Ny + Nz2));
					}
				} else {
					shade = background;
				}
				inputData[pixel] = inputData[pixel+1] = inputData[pixel+2] = shade;
	        }
	    }
	}
}

/**
 * Produces an oil painting effect on the image.
 * NOTE: This filter can be very slow, especially at higher ranges. Use with caution.
 */
function OilFilter(){
	this.name = "Oil Painting";
	this.defaultValues = {
		range : 3,
	};
	this.valueRanges = {
		range : {min:0, max:5},
	};
	this.filter = function(input,values){
		var width = input.width, height = input.height;
	  	var inputData = input.data;
	  	var outputData = [];
	  	if(values === undefined){ values = this.defaultValues; }
	  	var range = (values.range === undefined) ? this.defaultValues.range : values.range;
	  	range = parseInt(range);
	  	var index = 0;
		var rHistogram = [];
		var gHistogram = [];
		var bHistogram = [];
		var rTotal = [];
		var gTotal = [];
		var bTotal = [];
		var levels = values.levels || 256;
	  	for (var y = 0; y < height; y++) {
	        for (var x = 0; x < width; x++) {
	            var pixel = (y*width + x)*4;
	            for (var i = 0; i < levels; i++){
				    rHistogram[i] = gHistogram[i] = bHistogram[i] = rTotal[i] = gTotal[i] = bTotal[i] = 0;
	        	}
	        	for (var row = -range; row <= range; row++) {
					var iy = y+row;
					var ioffset;
					if (0 <= iy && iy < height) {
						ioffset = iy*width;
						for (var col = -range; col <= range; col++) {
							var ix = x+col;
							if (0 <= ix && ix < width) {
								var r = inputData[(ioffset+ix)*4]
								var g = inputData[(ioffset+ix)*4+1]
								var b = inputData[(ioffset+ix)*4+2]
								var ri = Math.floor(r*levels/256);
								var gi = Math.floor(g*levels/256);
								var bi = Math.floor(b*levels/256);
								rTotal[ri] += r;
								gTotal[gi] += g;
								bTotal[bi] += b;
								rHistogram[ri]++;
								gHistogram[gi]++;
								bHistogram[bi]++;
							}
						}
					}
				}
				var r = 0, g = 0, b = 0;
				for (var i = 1; i < levels; i++) {
					if (rHistogram[i] > rHistogram[r]){
						r = i;
					}
					if (gHistogram[i] > gHistogram[g]){
						g = i;
					}
					if (bHistogram[i] > bHistogram[b]){
						b = i;
					}
				}
				r = rTotal[r] / rHistogram[r];
				g = gTotal[g] / gHistogram[g];
				b = bTotal[b] / bHistogram[b];
				outputData[pixel] = r;
				outputData[pixel+1] = g;
				outputData[pixel+2] = b;
				outputData[pixel+3] = inputData[pixel+3];
	        }
	    }
	    for(var k = 0; k < outputData.length; k++){
  			inputData[k] = outputData[k];
  		}
	}
}

/**
 * Pixelates the image i.e. divides the image into blocks of color.
 */
function PixelationFilter(){
	this.name = "Pixelation";
	this.defaultValues = {
		size : 5
	};
	this.valueRanges = {
		size : {min:1, max:50}
	};
	this.filter = function(input,values){
		var width = input.width, height = input.height;
	  	var inputData = input.data;
	  	if(values === undefined){ values = this.defaultValues; }
	  	var size = (values.size === undefined) ? this.defaultValues.size : values.size;
	  	size = parseInt(size);
	  	var pixels = [];
	  	for (var y = 0; y < height; y+=size) {
	        for (var x = 0; x < width; x+=size) {
	            var pixel = (y*width + x)*4;
	            var w = Math.min(size, width-x);
	            var h = Math.min(size, height-y);
	            var t = w*h;
	            var r = 0, g = 0, b = 0;
	            for(var by = y; by < y+h; by++){
	            	for(var bx = x; bx < x+w; bx++){
	            		var bPixel = (by*width + bx)*4;
	            		r += inputData[bPixel];
	            		g +=  inputData[bPixel+1];
	            		b += inputData[bPixel+2];
	            	}
	            }
	            for(var by = y; by < y+h; by++){
	            	for(var bx = x; bx < x+w; bx++){
	            		var bPixel = (by*width + bx)*4;
	            		inputData[bPixel] = r/t;
	            		inputData[bPixel+1] = g/t;
	            		inputData[bPixel+2] = b/t;
	            	}
	            }
	        }
	    }
	}
}

/**
 * Adjust the factor of each RGB color value in the image.
 */
function RGBAdjustFilter(){
	this.name = "RGBAdjust";
	this.defaultValues = {
		red: 1.0,
		green: 1.0,
		blue: 1.0
	};
	this.valueRanges = {
		red: {min: 0.0, max: 2.0},
		green: {min: 0.0, max: 2.0},
		blue: {min: 0.0, max: 2.0}
	};
	this.filter = function(input,values){
		var width = input.width, height = input.height;
	  	var inputData = input.data;
	  	if(values === undefined){ values = this.defaultValues; }
	  	var red = (values.red === undefined) ? this.defaultValues.red : values.red;
	  	var green = (values.green === undefined) ? this.defaultValues.green : values.green;
	  	var blue = (values.blue === undefined) ? this.defaultValues.blue : values.blue;
	  	if(red < 0){ red = 0; }
	  	if(green < 0){ green = 0; }
	  	if(blue < 0){ blue = 0; }
	  	for (var y = 0; y < height; y++) {
	        for (var x = 0; x < width; x++) {
	            var pixel = (y*width + x)*4;
	            inputData[pixel] *= red;
	            inputData[pixel+1] *= green;
	            inputData[pixel+2] *= blue;
	        }
	    }
	}
}

/**
 * Adjusts the saturation value of the image. Values over 1 increase saturation while values below decrease saturation.
 * For a true grayscale effect, use the grayscale filter instead.
 */
function SaturationFilter(){
	this.name = "Saturation";
	this.defaultValues = {
		amount : 1.0
	};
	this.valueRanges = {
		amount : {min:0.0, max:2.0}
	};
	this.filter = function(input,values){
		var width = input.width, height = input.height;
	  	var inputData = input.data;
	  	if(values === undefined){ values = this.defaultValues; }
	  	var amount = (values.amount === undefined) ? this.defaultValues.amount : values.amount;
		var RW = 0.3086;
		var RG = 0.6084;
		var RB = 0.0820;
	  	var a = (1 - amount) * RW + amount;
		var b = (1 - amount) * RW;
	  	var c = (1 - amount) * RW;
	  	var d = (1 - amount) * RG;
	  	var e = (1 - amount) * RG + amount;
	  	var f = (1 - amount) * RG;
	  	var g = (1 - amount) * RB;
	  	var h = (1 - amount) * RB;
	  	var i = (1 - amount) * RB + amount;
	  	for (var y = 0; y < height; y++) {
	        for (var x = 0; x < width; x++) {
	            var pixel = (y*width + x)*4;
		        inputData[pixel]   = a*inputData[pixel] + d*inputData[pixel+1] + g*inputData[pixel+2];
				inputData[pixel+1] = b*inputData[pixel] + e*inputData[pixel+1] + h*inputData[pixel+2];
				inputData[pixel+2]  = c*inputData[pixel] + f*inputData[pixel+1] + i*inputData[pixel+2];
	        }
	    }
	}
}

/**
 * Sharpens the image slightly. For increased effect, apply the filter multiple times.
 */
function SharpenFilter(){
	this.name = "Sharpen";
	this.defaultValues = {
	};
	this.valueRanges = {
	};
	if(!FilterUtils){
		if(console){
			console.error("Unable to find filterutils.js, please include this file! (Required by " + this.name + " filter)");
		}
		return;
	}
	var filterUtils = new FilterUtils();
	this.filter = function(input,values){
		var width = input.width, height = input.height;
	  	var inputData = input.data;
	  	var matrix = [ 0,-values.weight, 0,
	  				  -values.weight,1 + 4 * values.weight,-values.weight,
	  				   0, -values.weight, 0];
	  	filterUtils.convolveFilter(inputData,matrix,width,height);
	}
}

/**
 * Produces a solarization effect on the image.
 */
function SolarizeFilter(){
	this.name = "Solarize";
	this.defaultValues = {
	};
	this.valueRanges = {
	};
	if(!FilterUtils){
		if(console){
			console.error("Unable to find filterutils.js, please include this file! (Required by " + this.name + " filter)");
		}
		return;
	}
	var filterUtils = new FilterUtils();
	this.filter = function(input,values){
		var width = input.width, height = input.height;
	  	var inputData = input.data;
  		var table = [];
  		for(var i = 0; i < 256; i++){
  			var val = (i/255 > 0.5) ? 2*(i/255-0.5) : 2*(0.5-i/255)
  			table[i] = parseInt(255 * val);
  		}
	  	filterUtils.tableFilter(inputData, table, width, height);
	}
}

export { BlurFilter, ContrastFilter, EdgeFilter, EmbossFilter, OilFilter, PixelationFilter, RGBAdjustFilter, SaturationFilter, SharpenFilter, SolarizeFilter }
