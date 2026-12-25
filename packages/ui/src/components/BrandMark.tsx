/** Geometric V-Flow vector emblem with live telemetry node. */
export function VFlowBrandMark({ size = 22 }: { size?: number }) {
	return (
		<svg
			width={size}
			height={size}
			viewBox="0 0 28 28"
			fill="none"
			xmlns="http://www.w3.org/2000/svg"
			aria-hidden="true"
			className="shrink-0"
		>
			<rect
				x="1"
				y="1"
				width="26"
				height="26"
				rx="7"
				fill="var(--vf-accent-bg)"
				stroke="var(--vf-accent-border)"
				strokeWidth="1.25"
			/>
			<path
				d="M7.5 8.5L14 19.5L20.5 8.5"
				stroke="var(--vf-accent)"
				strokeWidth="2.35"
				strokeLinecap="round"
				strokeLinejoin="round"
			/>
			<circle cx="14" cy="9.25" r="2.1" fill="var(--vf-succeeded)" />
		</svg>
	);
}
