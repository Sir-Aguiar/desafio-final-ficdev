"use client";

import Checkbox, { type CheckboxProps } from "@mui/material/Checkbox";
import FormControl from "@mui/material/FormControl";
import FormControlLabel from "@mui/material/FormControlLabel";
import Typography from "@mui/material/Typography";
import {
  Controller,
  type FieldErrors,
  type FieldPath,
  type FieldValues,
  type UseControllerProps,
} from "react-hook-form";
import { getFieldErrorMessage } from "./field-error";

type InputProps<
  TFieldValues extends FieldValues,
  TName extends FieldPath<TFieldValues>,
> = UseControllerProps<TFieldValues, TName> &
  Omit<CheckboxProps, "name" | "defaultValue" | "value"> & {
    errors: FieldErrors<TFieldValues>;
    label: string;
    value?: boolean;
    formControlProps?: Omit<React.ComponentProps<typeof FormControl>, "error">;
    children?: React.ReactNode;
  };

/**
 * Checkbox do Material UI ligado ao `control` do React Hook Form.
 * O valor gravado no formulário é `true` ou `false`.
 */
const RHFCheckBox = <
  TFieldValues extends FieldValues,
  TName extends FieldPath<TFieldValues>,
>({
  control,
  name,
  label,
  errors,
  defaultValue,
  rules,
  shouldUnregister,
  disabled,
  formControlProps,
  onChange,
  value,
  children,
  slotProps,
  ...props
}: InputProps<TFieldValues, TName>) => {
  const message = getFieldErrorMessage(errors, name);

  return (
    <Controller
      control={control}
      name={name}
      defaultValue={defaultValue}
      rules={rules}
      shouldUnregister={shouldUnregister}
      disabled={disabled}
      render={({ field }) => (
        <FormControl
          fullWidth
          {...formControlProps}
          disabled={field.disabled || formControlProps?.disabled}
          error={Boolean(message)}
        >
          <FormControlLabel
            control={
              <Checkbox
                {...props}
                slotProps={{
                  ...slotProps,
                  input: {
                    ...(typeof slotProps?.input === "object" ? slotProps.input : {}),
                    ref: field.ref,
                  },
                }}
                name={field.name}
                onBlur={field.onBlur}
                disabled={field.disabled || disabled}
                checked={value ?? Boolean(field.value)}
                onChange={(event, checked) => {
                  field.onChange(checked);
                  onChange?.(event, checked);
                }}
              />
            }
            label={
              <span className="flex items-center">
                {label}
                {children}
              </span>
            }
          />
          {message ? (
            <Typography color="error" sx={{ fontSize: "13px" }}>
              {message}
            </Typography>
          ) : null}
        </FormControl>
      )}
    />
  );
};

export default RHFCheckBox;
