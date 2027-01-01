package com.raxim.myscoutee;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.mockStatic;

import org.junit.jupiter.api.Tag;
import org.junit.jupiter.api.Test;
import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.boot.security.autoconfigure.UserDetailsServiceAutoConfiguration;
import org.springframework.context.support.GenericApplicationContext;

@Tag("standard")
class MainTest {
    @Test
    void startsTheTemplateWithTheSuppliedArgumentsAndItsOwnAuthentication() {
        String[] args = {"--spring.profiles.active=test", "--server.port=0"};
        try (var launcher = mockStatic(SpringApplication.class);
                var context = new GenericApplicationContext()) {
            launcher.when(() -> SpringApplication.run(Main.class, args)).thenAnswer(call -> {
                Class<?> source = call.getArgument(0);
                context.registerBean(source);
                context.refresh();
                return context;
            });
            Main.main(args);
            launcher.verify(() -> SpringApplication.run(Main.class, args));
            var app = context.getBean(Main.class);
            assertThat(app.getClass().getAnnotation(SpringBootApplication.class).exclude())
                    .contains(UserDetailsServiceAutoConfiguration.class);
        }
    }
}
