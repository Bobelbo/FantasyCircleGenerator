<script>
	import {SVG} from '@svgdotjs/svg.js';
	import ShapeLib from '../../scripts/ShapeLib.js' 
	import { onMount } from 'svelte';

	// Binds
	let color = '#00FF00';
	let shape = 'Circle';
	let sides = 4;

	let image;

	// Vars
	const imgSize = 100;
	let draw;
	let lastDrawnShape;

	onMount(() => {
		draw = SVG().addTo(image).size(imgSize*2,imgSize*2);
		lastDrawnShape = draw.circle(100,100)
			.stroke({color: color, width: 5})
			.fill({opacity: 0})
			.center(imgSize, imgSize);
	})

	$: hideSides = shape == 'Circle'; 

	$: {
		if (draw !== undefined) {
			lastDrawnShape.remove();
			lastDrawnShape = ShapeLib.Shapes[shape](draw, imgSize, sides)
				.stroke({color: color, width: 5})
				.fill({opacity: 0})
				.center(imgSize,imgSize);
		}
	}
</script>

<div class="picker body">
	<div class="flex-container">
		<div class="flex-container">
			<!--Shape Picker-->
			<select bind:value={shape} class="normalize {hideSides?'full':''}"> 
				{#each ShapeLib.getSupportedShapes() as item}
					<option value={item} class="normalize" type="text">{item}</option>
				{/each}
			</select>
			<input bind:value={sides} class="normalize half {hideSides?'hidden':''}" type="number" min=3 max=10>
		</div>

		<!--Color Picker-->
		<input bind:value={color} class="normalize half" type="text">
	</div>

	<!--Image-->
	<div bind:this={image}></div>
</div>

<style>
	.hidden {
		display: none;
	}

	.full {
		width: 100%;
	}

	.half {
		width: 50%;
	}

	.flex-container {
		flex: 1;
		display: flex;
		flex-direction: row;
	}

	.picker.body {
		text-align: center;
		display: block;
		padding: 1em;
		max-width: 240px;
		margin: 0 auto;
	}

	.normalize {
		color: #ff3e00;
		text-transform: uppercase;
		text-align: center;
		font-size: 4rem;
		font-weight: 100;
		border: none;
	}

	.normalize:focus {
		outline: none;
	}

	@media (min-width: 640px) {
		.picker.body {
			max-width: none;
		}
	}
</style>