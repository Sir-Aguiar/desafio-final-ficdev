"use client";

import Button from "@mui/material/Button";
import FormHelperText from "@mui/material/FormHelperText";
import { useEffect, useRef } from "react";
import {
  Controller,
  type FieldErrors,
  type FieldPath,
  type FieldValues,
  type UseControllerProps,
} from "react-hook-form";
import { getFieldErrorMessage } from "./field-error";

function arquivoSelecionado(valor: unknown) {
  return valor instanceof File ? valor : null;
}

type InputProps<
  TFieldValues extends FieldValues,
  TName extends FieldPath<TFieldValues>,
> = UseControllerProps<TFieldValues, TName> & {
  errors: FieldErrors<TFieldValues>;
  label: string;
  accept?: string;
};

/**
 * Botão de arquivo do Material UI ligado ao `control` do React Hook Form.
 * O valor gravado é o `File` escolhido, ou `null` quando não há arquivo.
 */
const RHFFileField = <
  TFieldValues extends FieldValues,
  TName extends FieldPath<TFieldValues>,
>({
  control,
  name,
  errors,
  label,
  accept,
  defaultValue,
  rules,
  shouldUnregister,
  disabled,
}: InputProps<TFieldValues, TName>) => {
  const message = getFieldErrorMessage(errors, name);
  const inputRef = useRef<HTMLInputElement>(null);
  const descricaoId = `${name}-arquivo`;

  return (
    <Controller
      control={control}
      name={name}
      defaultValue={defaultValue}
      rules={rules}
      shouldUnregister={shouldUnregister}
      disabled={disabled}
      render={({ field }) => {
        const arquivo = arquivoSelecionado(field.value);

        return (
          <ArquivoControlado
            nome={field.name}
            arquivo={arquivo}
            accept={accept}
            label={label}
            message={message}
            descricaoId={descricaoId}
            disabled={field.disabled || disabled}
            inputRef={inputRef}
            onBlur={field.onBlur}
            onChange={(proximo) => field.onChange(proximo)}
          />
        );
      }}
    />
  );
};

function ArquivoControlado({
  nome,
  arquivo,
  accept,
  label,
  message,
  descricaoId,
  disabled,
  inputRef,
  onBlur,
  onChange,
}: {
  nome: string;
  arquivo: File | null;
  accept?: string;
  label: string;
  message?: string;
  descricaoId: string;
  disabled?: boolean;
  inputRef: React.RefObject<HTMLInputElement | null>;
  onBlur: () => void;
  onChange: (arquivo: File | null) => void;
}) {
  useEffect(() => {
    if (!arquivo && inputRef.current) inputRef.current.value = "";
  }, [arquivo, inputRef]);

  return (
    <div className="flex flex-col items-start gap-1">
      <Button
        component="label"
        variant="outlined"
        disabled={disabled}
        aria-invalid={Boolean(message)}
        aria-describedby={message ? descricaoId : undefined}
      >
        {label}
        <input
          ref={inputRef}
          type="file"
          name={nome}
          accept={accept}
          hidden
          disabled={disabled}
          onBlur={onBlur}
          onChange={(event) => {
            onChange(event.target.files?.[0] ?? null);
          }}
        />
      </Button>
      {arquivo ? (
        <p className="text-xs text-black">{arquivo.name}</p>
      ) : null}
      {message ? (
        <FormHelperText id={descricaoId} error sx={{ mx: 0 }}>
          {message}
        </FormHelperText>
      ) : null}
    </div>
  );
}

export default RHFFileField;
