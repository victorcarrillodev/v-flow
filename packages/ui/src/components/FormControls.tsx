import type {
	InputHTMLAttributes,
	ReactNode,
	SelectHTMLAttributes,
	TextareaHTMLAttributes,
} from "react";
import { cn } from "../lib/cn.js";

export function FieldLabel({ htmlFor, children }: { htmlFor?: string; children: ReactNode }) {
	return (
		<label htmlFor={htmlFor} className="vf-type-label">
			{children}
		</label>
	);
}

export function TextInput({
	className,
	inputClassName,
	leadingIcon,
	...props
}: InputHTMLAttributes<HTMLInputElement> & { leadingIcon?: ReactNode; inputClassName?: string }) {
	if (leadingIcon) {
		return (
			<div className={cn("relative flex items-center", className)}>
				<span
					aria-hidden="true"
					className="pointer-events-none absolute left-2.5 flex items-center"
					style={{ color: "var(--vf-text-muted)" }}
				>
					{leadingIcon}
				</span>
				<input
					{...props}
					className={cn("vf-input w-full py-2 pr-3 pl-9 text-[15px]", inputClassName)}
				/>
			</div>
		);
	}
	return <input {...props} className={cn("vf-input px-3 py-2 text-[15px]", className)} />;
}

export function TextArea({ className, ...props }: TextareaHTMLAttributes<HTMLTextAreaElement>) {
	return <textarea {...props} className={cn("vf-input px-3 py-2 text-[15px]", className)} />;
}

export function SelectInput({
	className,
	children,
	...props
}: SelectHTMLAttributes<HTMLSelectElement>) {
	return (
		<select {...props} className={cn("vf-select py-2 pr-8 pl-3 text-[15px]", className)}>
			{children}
		</select>
	);
}
