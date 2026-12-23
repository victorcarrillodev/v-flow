import type { InputHTMLAttributes, ReactNode, TextareaHTMLAttributes } from "react";

export function FieldLabel({ htmlFor, children }: { htmlFor?: string; children: ReactNode }) {
	return (
		<label
			htmlFor={htmlFor}
			className="text-xs font-medium"
			style={{ color: "var(--vf-text-muted)" }}
		>
			{children}
		</label>
	);
}

export function TextInput({ className = "", ...props }: InputHTMLAttributes<HTMLInputElement>) {
	return (
		<input
			{...props}
			className={`rounded-md px-2.5 py-1.5 text-xs transition-colors duration-150 ${className}`}
			style={{
				background: "var(--vf-surface-elevated)",
				border: "1px solid var(--vf-border)",
				color: "var(--vf-text)",
				...props.style,
			}}
		/>
	);
}

export function TextArea({
	className = "",
	...props
}: TextareaHTMLAttributes<HTMLTextAreaElement>) {
	return (
		<textarea
			{...props}
			className={`rounded-md px-2.5 py-2 text-xs transition-colors duration-150 ${className}`}
			style={{
				background: "var(--vf-surface-elevated)",
				border: "1px solid var(--vf-border)",
				color: "var(--vf-text)",
				...props.style,
			}}
		/>
	);
}
