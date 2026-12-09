package com.nganu.delivery_dash.config;

import com.nganu.delivery_dash.security.AuthInterceptor;
import com.nganu.delivery_dash.security.AuthPrincipal;
import com.nganu.delivery_dash.security.GameAuthInterceptor;
import lombok.RequiredArgsConstructor;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Configuration;
import org.springframework.core.MethodParameter;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.support.WebDataBinderFactory;
import org.springframework.web.context.request.NativeWebRequest;
import org.springframework.web.context.request.RequestAttributes;
import org.springframework.web.method.support.HandlerMethodArgumentResolver;
import org.springframework.web.method.support.ModelAndViewContainer;
import org.springframework.web.server.ResponseStatusException;
import org.springframework.web.servlet.config.annotation.CorsRegistry;
import org.springframework.web.servlet.config.annotation.InterceptorRegistry;
import org.springframework.web.servlet.config.annotation.WebMvcConfigurer;

import java.util.List;

@Configuration
@RequiredArgsConstructor
public class WebConfig implements WebMvcConfigurer {

    private final AuthInterceptor authInterceptor;
    private final GameAuthInterceptor gameAuthInterceptor;

    /** Origin browser yang diizinkan (pola, dipisah koma). Unity/ESP tidak terpengaruh CORS. */
    @Value("${app.cors.allowed-origins:http://localhost:*,http://127.0.0.1:*}")
    private String[] allowedOrigins;

    @Override
    public void addInterceptors(InterceptorRegistry registry) {
        // Endpoint web dashboard wajib token USER/ADMIN.
        // /api/auth, /api/game/auth & /api/game/pair (Unity) & /api/mqtt tetap terbuka.
        registry.addInterceptor(authInterceptor)
                .addPathPatterns("/api/sessions/**", "/api/users/**", "/api/admin/**", "/api/iot/**",
                        "/api/game/pairing", "/api/game/pairing/**",
                        "/api/game/rfid/listen", "/api/game/rfid/listen/**");

        // Endpoint sesi game wajib token GAME (hasil pairing / RFID Unity).
        registry.addInterceptor(gameAuthInterceptor)
                .addPathPatterns("/api/game/session/**");
    }

    @Override
    public void addCorsMappings(CorsRegistry registry) {
        registry.addMapping("/api/**")
                .allowedOriginPatterns(allowedOrigins)
                .allowedMethods("GET", "POST", "PUT", "DELETE", "OPTIONS")
                .allowedHeaders("*");
    }

    @Override
    public void addArgumentResolvers(List<HandlerMethodArgumentResolver> resolvers) {
        resolvers.add(new HandlerMethodArgumentResolver() {
            @Override
            public boolean supportsParameter(MethodParameter parameter) {
                return AuthPrincipal.class.equals(parameter.getParameterType());
            }

            @Override
            public Object resolveArgument(MethodParameter parameter, ModelAndViewContainer mav,
                    NativeWebRequest webRequest, WebDataBinderFactory binderFactory) {
                Object p = webRequest.getAttribute(AuthPrincipal.REQUEST_ATTRIBUTE, RequestAttributes.SCOPE_REQUEST);
                if (p == null) {
                    throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Belum login");
                }
                return p;
            }
        });
    }
}
